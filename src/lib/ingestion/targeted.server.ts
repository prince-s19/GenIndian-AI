import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { discoverOfficialPages } from "./discover.server";
import { dedupeSchemes, normalizeMyschemeRecord } from "./normalize";
import { persistNormalizedSchemes } from "./run-ingestion.server";
import { apifyRequest, isApifyConfigured } from "./sources";
import type { NormalizedScheme } from "./types";

/**
 * Targeted, query-driven MyScheme ingestion.
 *
 * MyScheme publishes 4700+ schemes. Crawling all of them on every question is
 * slow, expensive and unnecessary, so this module scrapes ONLY the schemes that
 * match what the citizen actually asked for: it resolves candidate scheme pages
 * from MyScheme's own search, drops the ones already stored and fresh, and runs
 * Apify against just the remaining handful of URLs. Over time the knowledge base
 * grows towards full coverage, one real question at a time.
 */

/** Re-scrape a stored scheme only when its snapshot is older than this. */
const FRESH_FOR_DAYS = 30;

/** Queries already attempted in this worker — never scrape the same ask twice. */
const attempted = new Map<string, number>();
const ATTEMPT_TTL_MS = 30 * 60 * 1000;

export interface TargetedIngestionResult {
  query: string;
  discovered: number;
  scraped: number;
  stored: number;
  skippedFresh: number;
  status: "ok" | "skipped" | "failed";
  reason?: string;
}

function cacheKey(query: string, state?: string | null): string {
  return `${query.trim().toLowerCase()}::${(state ?? "").toLowerCase()}`;
}

/**
 * Runs the Apify crawler against an explicit URL list, polling with backoff and
 * reading whatever the dataset holds even if the run times out — a partial
 * harvest is better than none.
 *
 * Government portals render their content from APIs that only answer Indian
 * IPs, so the crawl is routed through an India residential connection.
 */
export async function runCrawler(
  urls: string[],
  options: { maxPages?: number; waitMs?: number; linksOnly?: boolean } = {},
): Promise<Record<string, unknown>[]> {
  if (urls.length === 0) return [];
  const actorId = process.env["APIFY_MYSCHEME_ACTOR_ID"] || "apify~website-content-crawler";
  const maxPages = options.maxPages ?? urls.length;
  const deadline = Date.now() + (options.waitMs ?? 150_000);

  const startResponse = await apifyRequest(`/acts/${actorId}/runs`, {
    method: "POST",
    body: JSON.stringify({
      startUrls: urls.map((url) => ({ url })),
      maxCrawlPages: maxPages,
      maxResults: maxPages,
      maxCrawlDepth: 0,
      crawlerType: "playwright:firefox",
      saveMarkdown: true,
      saveHtml: false,
      removeCookieWarnings: true,
      removeElementsCssSelector: "nav, footer, script, style, noscript",
      maxConcurrency: 5,
      requestTimeoutSecs: 45,
      maxRequestRetries: 2,
      waitForSelectorSecs: 15,
      proxyConfiguration: {
        useApifyProxy: true,
        apifyProxyGroups: ["RESIDENTIAL"],
        apifyProxyCountry: "IN",
      },
    }),
  });
  const run = (await startResponse.json()) as { data?: { id: string; defaultDatasetId: string } };
  const runId = run.data?.id;
  const datasetId = run.data?.defaultDatasetId;
  if (!runId || !datasetId) throw new Error("Apify did not return a run id");

  let delay = 3000;
  let status = "RUNNING";
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, delay));
    delay = Math.min(delay * 1.4, 10_000);
    const statusResponse = await apifyRequest(`/actor-runs/${runId}`);
    const body = (await statusResponse.json()) as { data?: { status?: string } };
    status = body.data?.status ?? "RUNNING";
    if (status !== "RUNNING" && status !== "READY") break;
  }

  const itemsResponse = await apifyRequest(
    `/datasets/${datasetId}/items?limit=${maxPages}&clean=true`,
  );
  const items = (await itemsResponse.json()) as Record<string, unknown>[];
  if (!Array.isArray(items) || items.length === 0) {
    if (status !== "SUCCEEDED") throw new Error(`Apify run ended with status ${status}`);
    return [];
  }
  return items;
}

/** Which of the candidate URLs are missing or stale in our own database. */
async function selectStaleUrls(urls: string[]): Promise<{ stale: string[]; fresh: number }> {
  if (urls.length === 0) return { stale: [], fresh: 0 };
  const slugs = urls.map((url) => url.split("/").filter(Boolean).pop()!.toLowerCase());
  const cutoff = new Date(Date.now() - FRESH_FOR_DAYS * 86_400_000).toISOString();
  const { data } = await supabaseAdmin
    .from("schemes")
    .select("slug, retrieved_at")
    .in("slug", slugs);
  const freshSlugs = new Set(
    (data ?? [])
      .filter((row) => (row.retrieved_at ?? "") > cutoff)
      .map((row) => row.slug.toLowerCase()),
  );
  const stale = urls.filter((url, index) => !freshSlugs.has(slugs[index]!));
  return { stale, fresh: urls.length - stale.length };
}

/**
 * Scrapes and stores only the schemes relevant to one question.
 * Safe to call inline: every failure degrades to "nothing new was added".
 */
export async function ingestSchemesForQuery(
  query: string,
  options: { state?: string | null; limit?: number; force?: boolean } = {},
): Promise<TargetedIngestionResult> {
  const trimmed = query.trim();
  const limit = Math.min(Math.max(options.limit ?? 6, 1), 20);
  const result: TargetedIngestionResult = {
    query: trimmed,
    discovered: 0,
    scraped: 0,
    stored: 0,
    skippedFresh: 0,
    status: "skipped",
  };
  if (trimmed.length < 4) return { ...result, reason: "query too short" };
  if (!isApifyConfigured()) return { ...result, reason: "Apify is not connected" };

  const key = cacheKey(trimmed, options.state ?? null);
  const last = attempted.get(key);
  if (!options.force && last && Date.now() - last < ATTEMPT_TTL_MS) {
    return { ...result, reason: "already attempted recently" };
  }
  attempted.set(key, Date.now());

  try {
    const pages = await discoverOfficialPages(trimmed, {
      state: options.state ?? null,
      limit,
    });
    const urls = pages.map((page) => page.url);
    result.discovered = urls.length;
    if (urls.length === 0) return { ...result, reason: "no matching scheme pages found" };

    const { stale, fresh } = await selectStaleUrls(urls);
    result.skippedFresh = fresh;
    if (stale.length === 0) return { ...result, status: "ok", reason: "all matches already fresh" };

    const records = await runCrawler(stale);
    result.scraped = records.length;

    const normalized = dedupeSchemes(
      records
        .map((record) => normalizeMyschemeRecord(record, { source: "apify-myscheme-targeted" }))
        .filter((scheme): scheme is NormalizedScheme => scheme !== null)
        // Quality gate: a page without any rules text is not usable guidance.
        .filter((scheme) => Boolean(scheme.description || scheme.benefits || scheme.eligibility_text)),
    );

    const persisted = await persistNormalizedSchemes(normalized);
    result.stored = persisted.inserted + persisted.updated;
    result.status = "ok";
    return result;
  } catch (error) {
    console.error("[targeted-ingest] failed", error);
    return {
      ...result,
      status: "failed",
      reason: error instanceof Error ? error.message : "targeted ingestion failed",
    };
  }
}