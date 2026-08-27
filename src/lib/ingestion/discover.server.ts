import { apifyRequest } from "./sources";

/**
 * Official scheme-page discovery.
 *
 * MyScheme's own search endpoint is served through a CDN that refuses requests
 * from outside India, so it cannot be called from our servers. Instead we ask a
 * search engine (through Apify) for pages restricted to official government
 * domains, and keep only real result URLs. Nothing is ever invented: a URL we
 * cannot see in the search results is simply not used.
 */

export interface DiscoveredPage {
  url: string;
  slug: string;
  title: string;
  score: number;
}

const OFFICIAL_HOST = /(^|\.)(gov\.in|nic\.in)$/i;

export function isOfficialHost(url: string): boolean {
  try {
    return OFFICIAL_HOST.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Token overlap between the scheme title we want and a candidate page title. */
export function titleScore(wanted: string, candidate: string): number {
  const a = new Set(normalizeName(wanted).split(" ").filter((w) => w.length > 2));
  const b = new Set(normalizeName(candidate).split(" ").filter((w) => w.length > 2));
  if (a.size === 0 || b.size === 0) return 0;
  let hits = 0;
  for (const word of a) if (b.has(word)) hits += 1;
  return hits / a.size;
}

interface OrganicResult {
  title?: string;
  url?: string;
  description?: string;
}

async function searchOnce(query: string, limit: number): Promise<OrganicResult[]> {
  const response = await apifyRequest(
    `/acts/apify~google-search-scraper/run-sync-get-dataset-items?timeout=120`,
    {
      method: "POST",
      body: JSON.stringify({
        queries: query,
        resultsPerPage: Math.min(Math.max(limit, 5), 20),
        maxPagesPerQuery: 1,
        countryCode: "in",
        languageCode: "en",
        saveHtml: false,
      }),
    },
  );
  const items = (await response.json()) as { organicResults?: OrganicResult[] }[];
  if (!Array.isArray(items)) return [];
  return items.flatMap((item) => item.organicResults ?? []);
}

/**
 * Find official pages for a scheme name (or a citizen's question).
 * `preferMyscheme` puts MyScheme results first — they carry structured
 * eligibility/benefit sections that scrape cleanly.
 */
export async function discoverOfficialPages(
  wanted: string,
  options: { state?: string | null; limit?: number; preferMyscheme?: boolean } = {},
): Promise<DiscoveredPage[]> {
  const limit = Math.min(Math.max(options.limit ?? 6, 1), 20);
  const terms = [wanted, options.state ?? ""].filter(Boolean).join(" ").trim();
  const queries = options.preferMyscheme === false
    ? [`${terms} scheme site:gov.in OR site:nic.in`]
    : [`site:myscheme.gov.in ${terms}`, `${terms} scheme site:gov.in`];

  const seen = new Map<string, DiscoveredPage>();
  for (const query of queries) {
    let results: OrganicResult[] = [];
    try {
      results = await searchOnce(query, limit);
    } catch (error) {
      console.warn("[discover] search failed", query, error);
      continue;
    }
    for (const result of results) {
      const url = (result.url ?? "").split("#")[0]!.split("?")[0]!;
      if (!url || !isOfficialHost(url) || seen.has(url)) continue;
      const slug = url.split("/").filter(Boolean).pop()!.toLowerCase();
      const title = result.title ?? slug.replace(/-/g, " ");
      seen.set(url, {
        url,
        slug,
        title,
        score: Math.max(
          titleScore(wanted, title),
          titleScore(wanted, `${title} ${result.description ?? ""}`),
        ),
      });
    }
    // A confident MyScheme hit makes the broader gov.in sweep unnecessary.
    if ([...seen.values()].some((page) => page.score >= 0.6 && page.url.includes("myscheme.gov.in"))) {
      break;
    }
  }

  return [...seen.values()]
    .sort((a, b) => {
      const bias = (page: DiscoveredPage) => (page.url.includes("myscheme.gov.in") ? 0.15 : 0);
      return b.score + bias(b) - (a.score + bias(a));
    })
    .slice(0, limit);
}