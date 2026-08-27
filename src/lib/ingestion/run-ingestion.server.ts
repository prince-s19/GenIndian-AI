import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { resolveEmbeddingProvider } from "@/lib/providers/embeddings.server";
import { dedupeSchemes, embeddingText, normalizeMyschemeRecord } from "./normalize";
import { resolveSchemeSource } from "./sources";
import type { NormalizedScheme } from "./types";

export interface PersistResult {
  inserted: number;
  updated: number;
  skipped: number;
  embedded: number;
}

/** Hostname of a URL, or an empty string when it cannot be parsed. */
function safeHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

/**
 * Upserts normalized schemes and (re)builds embeddings only for new or changed
 * records. Shared by the full refresh and the targeted, query-driven scraper.
 */
export async function persistNormalizedSchemes(
  normalized: NormalizedScheme[],
): Promise<PersistResult> {
  const result: PersistResult = { inserted: 0, updated: 0, skipped: 0, embedded: 0 };
  if (normalized.length === 0) return result;

  const { data: existingRows } = await supabaseAdmin.from("schemes").select("id, slug, content_hash");
  const existing = new Map(
    (existingRows ?? []).map((row) => [row.slug, { id: row.id, hash: row.content_hash }]),
  );

  const changed: NormalizedScheme[] = [];
  for (const scheme of normalized) {
    const prior = existing.get(scheme.slug);
    if (prior && prior.hash === scheme.content_hash) {
      result.skipped += 1;
      continue;
    }
    changed.push(scheme);
    if (prior) result.updated += 1;
    else result.inserted += 1;
  }
  if (changed.length === 0) return result;

  const { data: upserted, error } = await supabaseAdmin
    .from("schemes")
    .upsert(
      changed.map((scheme) => {
        // A scraped page counts as authoritative only when it came from an official
        // government domain AND actually carries scheme rules text.
        const official =
          /(^|\.)(gov\.in|nic\.in)$/i.test(safeHost(scheme.source_url)) &&
          Boolean(scheme.description || scheme.benefits || scheme.eligibility_text);
        return {
          ...scheme,
          raw: scheme.raw as never,
          is_verified: official,
          verification_status: official ? "VERIFIED" : "UNVERIFIED",
          last_verified: official ? scheme.retrieved_at : null,
        };
      }),
      { onConflict: "slug" },
    )
    .select("id, slug");
  if (error) throw new Error(`Failed to store schemes: ${error.message}`);

  const idBySlug = new Map((upserted ?? []).map((row) => [row.slug, row.id]));
  const embedder = resolveEmbeddingProvider();
  const texts = changed.map((scheme) => embeddingText(scheme));
  const vectors = await embedder.embed(texts);

  const embeddingRows = changed
    .map((scheme, index) => {
      const schemeId = idBySlug.get(scheme.slug);
      const vector = vectors[index];
      if (!schemeId || !vector) return null;
      return {
        scheme_id: schemeId,
        content: texts[index]!,
        embedding: JSON.stringify(vector),
        model_version: embedder.name,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  if (embeddingRows.length > 0) {
    await supabaseAdmin
      .from("scheme_embeddings")
      .delete()
      .in(
        "scheme_id",
        embeddingRows.map((row) => row.scheme_id),
      );
    const { error: embedError } = await supabaseAdmin
      .from("scheme_embeddings")
      .insert(embeddingRows as never);
    if (embedError) throw new Error(`Failed to store embeddings: ${embedError.message}`);
    result.embedded = embeddingRows.length;
  }
  return result;
}

export interface IngestionSummary {
  runId: string | null;
  source: string;
  fetched: number;
  inserted: number;
  updated: number;
  skipped: number;
  embedded: number;
  status: "succeeded" | "failed";
  error?: string;
}

/**
 * MyScheme -> Apify (or verified seed) -> normalize -> dedupe -> Postgres -> embeddings.
 * Unchanged schemes (same content hash) are skipped so embeddings are not recomputed.
 */
export async function runSchemeIngestion(options: {
  limit?: number;
  preferSeed?: boolean;
  triggeredBy?: string | null;
}): Promise<IngestionSummary> {
  const limit = options.limit ?? 60;
  const source = resolveSchemeSource(options.preferSeed ?? false);

  const { data: runRow } = await supabaseAdmin
    .from("scheme_ingestion_runs")
    .insert({
      source: source.name,
      status: "running",
      triggered_by: options.triggeredBy ?? null,
    })
    .select("id")
    .single();
  const runId = runRow?.id ?? null;

  const summary: IngestionSummary = {
    runId,
    source: source.name,
    fetched: 0,
    inserted: 0,
    updated: 0,
    skipped: 0,
    embedded: 0,
    status: "succeeded",
  };

  try {
    const { records } = await source.fetchSchemes(limit);
    summary.fetched = records.length;

    const normalized = dedupeSchemes(
      records
        .map((record) => normalizeMyschemeRecord(record, { source: source.name }))
        .filter((scheme): scheme is NormalizedScheme => scheme !== null),
    );
    const persisted = await persistNormalizedSchemes(normalized);
    summary.inserted = persisted.inserted;
    summary.updated = persisted.updated;
    summary.skipped = persisted.skipped;
    summary.embedded = persisted.embedded;
  } catch (error) {
    summary.status = "failed";
    summary.error = error instanceof Error ? error.message : "Ingestion failed";
    console.error("[ingestion] failed", error);
  }

  if (runId) {
    await supabaseAdmin
      .from("scheme_ingestion_runs")
      .update({
        status: summary.status,
        finished_at: new Date().toISOString(),
        fetched_count: summary.fetched,
        inserted_count: summary.inserted,
        updated_count: summary.updated,
        skipped_count: summary.skipped,
        embedded_count: summary.embedded,
        error: summary.error ?? null,
      })
      .eq("id", runId);
  }

  return summary;
}