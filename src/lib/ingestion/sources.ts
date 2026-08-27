import { SEED_MYSCHEME_RECORDS } from "./seed-schemes";
import type { GovernmentSchemeSource, SchemeSourceResult } from "./types";

const APIFY_GATEWAY = "https://connector-gateway.lovable.dev/apify";
const MYSCHEME_START_URL = "https://www.myscheme.gov.in/search";
/** Generic site crawler actor — works without owning a bespoke MyScheme actor. */
const DEFAULT_ACTOR_ID = "apify~website-content-crawler";

function apifyKey(): string | undefined {
  return process.env["APIFY_API_KEY"] || undefined;
}

export function isApifyConfigured(): boolean {
  return Boolean(apifyKey() && process.env["LOVABLE_API_KEY"]);
}

/**
 * Gateway-backed Apify call with bounded retries. 4xx failures are permanent
 * (bad actor, revoked access) and are surfaced immediately; 429/5xx back off.
 */
export async function apifyRequest(path: string, init: RequestInit = {}): Promise<Response> {
  if (!isApifyConfigured()) throw new Error("Apify is not connected");
  let lastError = "";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45_000);
    try {
      const response = await fetch(`${APIFY_GATEWAY}${path}`, {
        ...init,
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${process.env["LOVABLE_API_KEY"]}`,
          "X-Connection-Api-Key": apifyKey()!,
          "Content-Type": "application/json",
          ...(init.headers ?? {}),
        },
      });
      if (response.ok) return response;
      const body = (await response.text()).slice(0, 400);
      lastError = `Apify request failed [${response.status}]: ${body}`;
      // Permanent client errors will not recover on retry.
      if (response.status < 500 && response.status !== 429) throw new Error(lastError);
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      if (lastError.startsWith("Apify request failed [4")) throw new Error(lastError);
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(lastError || "Apify request failed");
}

const apifyFetch = apifyRequest;

/** Live MyScheme ingestion through the workspace Apify connection. */
export class ApifyMyschemeSource implements GovernmentSchemeSource {
  readonly name = "apify-myscheme";

  async fetchSchemes(limit: number): Promise<SchemeSourceResult> {
    const actorId = process.env["APIFY_MYSCHEME_ACTOR_ID"] || DEFAULT_ACTOR_ID;
    const startResponse = await apifyFetch(`/acts/${actorId}/runs`, {
      method: "POST",
      body: JSON.stringify({
        startUrls: [{ url: MYSCHEME_START_URL }],
        maxCrawlPages: Math.max(limit + 5, 25),
        maxResults: limit + 5,
        includeUrlGlobs: [{ glob: "https://www.myscheme.gov.in/schemes/**" }],
        crawlerType: "playwright:adaptive",
        saveMarkdown: true,
        removeCookieWarnings: true,
        maxConcurrency: 5,
      }),
    });
    const run = (await startResponse.json()) as {
      data?: { id: string; defaultDatasetId: string };
    };
    const runId = run.data?.id;
    const datasetId = run.data?.defaultDatasetId;
    if (!runId || !datasetId) throw new Error("Apify did not return a run id");

    // Poll at a slow interval until the run reaches a terminal state.
    const deadline = Date.now() + 4 * 60 * 1000;
    let status = "RUNNING";
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 5000));
      const statusResponse = await apifyFetch(`/actor-runs/${runId}`);
      const body = (await statusResponse.json()) as { data?: { status?: string } };
      status = body.data?.status ?? "RUNNING";
      if (status !== "RUNNING" && status !== "READY") break;
    }
    if (status !== "SUCCEEDED" && status !== "TIMED-OUT") {
      throw new Error(`Apify run ended with status ${status}`);
    }

    const itemsResponse = await apifyFetch(`/datasets/${datasetId}/items?limit=${limit}&clean=true`);
    const items = (await itemsResponse.json()) as Record<string, unknown>[];
    return { records: Array.isArray(items) ? items : [], source: this.name };
  }
}

/** Verified offline transcription of MyScheme records — the always-available fallback. */
export class SeedFileSource implements GovernmentSchemeSource {
  readonly name = "seed-myscheme";

  async fetchSchemes(limit: number): Promise<SchemeSourceResult> {
    return { records: SEED_MYSCHEME_RECORDS.slice(0, limit), source: this.name };
  }
}

export function resolveSchemeSource(preferSeed = false): GovernmentSchemeSource {
  if (!preferSeed && isApifyConfigured()) return new ApifyMyschemeSource();
  return new SeedFileSource();
}