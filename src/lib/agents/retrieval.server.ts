import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { resolveEmbeddingProvider } from "@/lib/providers/embeddings.server";
import type { SchemeRecord } from "./eligibility";

const SCHEME_COLUMNS =
  "id, slug, name, description, benefits, eligibility_text, age_min, age_max, income_max, occupations, states, social_categories, gender, documents, application_process, application_url, ministry, category, source_url";

export interface RetrievedScheme {
  scheme: SchemeRecord;
  similarity: number;
}

/** Progress record for a single retrieval, so the UI can show what happened. */
export interface RetrievalTrace {
  /** True when the stored knowledge base did not answer and Apify was run. */
  scrapeAttempted: boolean;
  /** How many freshly scraped scheme pages were stored for this question. */
  scraped: number;
}

/** Word-overlap between what the citizen asked for and a scheme's own name. */
function nameMatchScore(query: string, scheme: SchemeRecord): number {
  const tokens = (text: string) =>
    new Set((text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []));
  const asked = tokens(query);
  if (asked.size === 0) return 0;
  const name = tokens(`${scheme.name} ${scheme.category ?? ""}`);
  let hits = 0;
  for (const word of asked) if (name.has(word)) hits += 1;
  return hits / asked.size;
}

/** Re-order candidates so a scheme the citizen named by title wins. */
function rankByAsk(query: string, entries: RetrievedScheme[]): RetrievedScheme[] {
  const seen = new Map<string, RetrievedScheme>();
  for (const entry of entries) if (!seen.has(entry.scheme.id)) seen.set(entry.scheme.id, entry);
  return [...seen.values()]
    .map((entry) => ({
      entry,
      rank: entry.similarity + 0.45 * nameMatchScore(query, entry.scheme),
    }))
    .sort((a, b) => b.rank - a.rank)
    .map(({ entry, rank }) => ({ scheme: entry.scheme, similarity: rank }));
}

/** Semantic retrieval over the stored MyScheme knowledge base, with keyword fallback. */
async function localRetrieve(
  query: string,
  limit = 12,
  options: { state?: string | null } = {},
): Promise<RetrievedScheme[]> {
  const trimmed = query.trim();
  if (trimmed) {
    try {
      const embedder = resolveEmbeddingProvider();
      const [vector] = await embedder.embed([trimmed]);
      if (vector) {
        const { data, error } = await supabaseAdmin.rpc("match_schemes", {
          query_embedding: JSON.stringify(vector),
          match_count: limit,
          ...(options.state ? { filter_state: options.state } : {}),
        });
        if (!error && data && data.length > 0) {
          const ids = data.map((row) => row.scheme_id);
          const { data: rows } = await supabaseAdmin
            .from("schemes")
            .select(SCHEME_COLUMNS)
            .in("id", ids);
          const byId = new Map((rows ?? []).map((row) => [row.id, row as SchemeRecord]));
          const semantic = data
            .map((row) => {
              const scheme = byId.get(row.scheme_id);
              return scheme ? { scheme, similarity: row.similarity } : null;
            })
            .filter((entry): entry is RetrievedScheme => entry !== null);
          // Also pull schemes whose title literally contains what was asked, so
          // "first graduate scholarship" always surfaces that exact scheme.
          const words = trimmed.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu)?.slice(0, 5) ?? [];
          let titleHits: RetrievedScheme[] = [];
          if (words.length > 0) {
            const { data: named } = await supabaseAdmin
              .from("schemes")
              .select(SCHEME_COLUMNS)
              .eq("is_verified", true)
              .or(words.map((word) => `name.ilike.%${word}%`).join(","))
              .limit(8);
            titleHits = ((named ?? []) as SchemeRecord[]).map((scheme) => ({
              scheme,
              similarity: 0.55,
            }));
          }
          return rankByAsk(trimmed, [...semantic, ...titleHits]).slice(0, limit);
        }
      }
    } catch (error) {
      console.error("[retrieval] vector search unavailable, falling back to keywords", error);
    }
  }

  const keywords = trimmed
    .toLowerCase()
    .match(/[\p{L}\p{N}]{4,}/gu)
    ?.slice(0, 6);
  let builder = supabaseAdmin
    .from("schemes")
    .select(SCHEME_COLUMNS)
    // Only officially verified schemes may be used as evidence.
    .eq("is_verified", true)
    .limit(limit);
  if (keywords && keywords.length > 0) {
    builder = builder.or(
      keywords
        .flatMap((word) => [`name.ilike.%${word}%`, `description.ilike.%${word}%`, `category.ilike.%${word}%`])
        .join(","),
    );
  }
  const { data: rows } = await builder;
  const results = (rows ?? []) as SchemeRecord[];
  if (results.length > 0) {
    return rankByAsk(
      trimmed,
      results.map((scheme, index) => ({ scheme, similarity: 0.5 - index * 0.01 })),
    );
  }

  const { data: fallback } = await supabaseAdmin
    .from("schemes")
    .select(SCHEME_COLUMNS)
    .eq("is_verified", true)
    .limit(limit);
  return ((fallback ?? []) as SchemeRecord[]).map((scheme, index) => ({
    scheme,
    similarity: 0.3 - index * 0.01,
  }));
}

export async function countSchemes(): Promise<number> {
  const { count } = await supabaseAdmin
    .from("schemes")
    .select("id", { count: "exact", head: true });
  return count ?? 0;
}

/** A stored answer is only trustworthy when something clearly matches the ask. */
function isWeak(entries: RetrievedScheme[]): boolean {
  const best = entries[0]?.similarity ?? 0;
  return entries.length < 3 || best < 0.62;
}

/**
 * Retrieval with just-in-time scraping: we search what we already hold, and only
 * when nothing convincing matches do we scrape the handful of MyScheme pages that
 * this specific question points at — never the whole 4700-scheme catalogue.
 */
export async function retrieveSchemes(
  query: string,
  limit = 12,
  options: { state?: string | null; allowLiveScrape?: boolean; trace?: RetrievalTrace } = {},
): Promise<RetrievedScheme[]> {
  const trace = options.trace;
  const first = await localRetrieve(query, limit, options);
  if (options.allowLiveScrape === false || !query.trim() || !isWeak(first)) return first;

  try {
    if (trace) trace.scrapeAttempted = true;
    const { ingestSchemesForQuery } = await import("@/lib/ingestion/targeted.server");
    const outcome = await ingestSchemesForQuery(query, {
      state: options.state ?? null,
      limit: 6,
    });
    if (trace) trace.scraped = outcome.stored;
    if (outcome.stored > 0) {
      const second = await localRetrieve(query, limit, options);
      if (second.length > 0) return second;
    }
  } catch (error) {
    console.error("[retrieval] live scrape unavailable", error);
  }
  return first;
}