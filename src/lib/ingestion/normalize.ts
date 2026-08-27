import { UNKNOWN, type NormalizedScheme } from "./types";

const INDIAN_STATES = [
  "Andhra Pradesh","Arunachal Pradesh","Assam","Bihar","Chhattisgarh","Goa","Gujarat","Haryana",
  "Himachal Pradesh","Jharkhand","Karnataka","Kerala","Madhya Pradesh","Maharashtra","Manipur",
  "Meghalaya","Mizoram","Nagaland","Odisha","Punjab","Rajasthan","Sikkim","Tamil Nadu","Telangana",
  "Tripura","Uttar Pradesh","Uttarakhand","West Bengal","Delhi","Jammu and Kashmir","Ladakh",
  "Puducherry","Chandigarh","Andaman and Nicobar Islands","Dadra and Nagar Haveli and Daman and Diu",
  "Lakshadweep",
];

const OCCUPATION_VOCAB: Record<string, string> = {
  farmer: "farmer",
  farming: "farmer",
  agriculture: "farmer",
  cultivator: "farmer",
  student: "student",
  scholar: "student",
  labour: "labourer",
  labourer: "labourer",
  worker: "labourer",
  artisan: "artisan",
  weaver: "artisan",
  fisherman: "fisherman",
  fisher: "fisherman",
  entrepreneur: "entrepreneur",
  business: "entrepreneur",
  unemployed: "unemployed",
  "self-employed": "entrepreneur",
};

const CATEGORY_VOCAB: Record<string, string> = {
  agriculture: "Agriculture",
  "agriculture,rural & environment": "Agriculture",
  farming: "Agriculture",
  education: "Education",
  "education & learning": "Education",
  scholarship: "Education",
  housing: "Housing",
  "housing & shelter": "Housing",
  health: "Health",
  "health & wellness": "Health",
  employment: "Employment",
  "skills & employment": "Employment",
  "women and child": "Women Welfare",
  "women & child": "Women Welfare",
  women: "Women Welfare",
  "social welfare": "Social Welfare",
  "social welfare & empowerment": "Social Welfare",
  "business & entrepreneurship": "Business",
};

const SOCIAL_CATEGORIES = ["SC", "ST", "OBC", "General", "EWS", "Minority"];

export function cleanText(value: unknown): string | null {
  if (value == null) return null;
  const text = Array.isArray(value)
    ? value.map((item) => cleanText(item)).filter(Boolean).join("\n")
    : String(value);
  const trimmed = text
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!trimmed || trimmed.toLowerCase() === "null" || trimmed.toLowerCase() === "n/a") return null;
  return trimmed;
}

export function toStringArray(value: unknown): string[] {
  if (value == null) return [];
  const list = Array.isArray(value) ? value : String(value).split(/\n|,|;|•|\u2022/);
  return Array.from(
    new Set(
      list
        .map((item) => cleanText(item))
        .filter((item): item is string => Boolean(item && item.length > 1)),
    ),
  );
}

export function slugFromUrl(url: string, fallbackName: string): string {
  try {
    const parsed = new URL(url);
    const last = parsed.pathname.split("/").filter(Boolean).pop();
    if (last) return last.toLowerCase();
  } catch {
    /* fall through to name-based slug */
  }
  return fallbackName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 80);
}

/** Parses "18 to 40 years", "above 60 years", "minimum age 21" — never guesses. */
export function parseAgeRange(text: string | null): { min: number | null; max: number | null } {
  if (!text) return { min: null, max: null };
  const lower = text.toLowerCase();
  const between = lower.match(/(\d{1,2})\s*(?:-|to|–|and)\s*(\d{1,2})\s*(?:years|yrs|year)/);
  if (between) return { min: Number(between[1]), max: Number(between[2]) };
  const above = lower.match(/(?:above|over|minimum|at least|more than|अधिक)\D{0,12}(\d{1,2})\s*(?:years|yrs|year)?/);
  const below = lower.match(/(?:below|under|up to|upto|maximum|less than)\D{0,12}(\d{1,2})\s*(?:years|yrs|year)?/);
  return {
    min: above ? Number(above[1]) : null,
    max: below ? Number(below[1]) : null,
  };
}

/** Parses annual income ceilings expressed in rupees, lakh or crore. */
export function parseIncomeCeiling(text: string | null): number | null {
  if (!text) return null;
  const lower = text.toLowerCase().replace(/,/g, "");
  const match = lower.match(
    /(?:income|आय|வருமானம்)[^0-9]{0,40}(\d+(?:\.\d+)?)\s*(lakh|lakhs|lac|crore|thousand)?/,
  );
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return null;
  switch (match[2]) {
    case "lakh":
    case "lakhs":
    case "lac":
      return amount * 100000;
    case "crore":
      return amount * 10000000;
    case "thousand":
      return amount * 1000;
    default:
      return amount;
  }
}

export function detectStates(...texts: (string | null | undefined)[]): string[] {
  const haystack = texts.filter(Boolean).join(" ").toLowerCase();
  if (!haystack) return [];
  if (/\ball india\b|\bcentral\b|\bnationwide\b/.test(haystack)) return [];
  return INDIAN_STATES.filter((state) => haystack.includes(state.toLowerCase()));
}

export function detectOccupations(...texts: (string | null | undefined)[]): string[] {
  const haystack = texts.filter(Boolean).join(" ").toLowerCase();
  const found = new Set<string>();
  for (const [keyword, canonical] of Object.entries(OCCUPATION_VOCAB)) {
    if (haystack.includes(keyword)) found.add(canonical);
  }
  return [...found];
}

export function detectSocialCategories(...texts: (string | null | undefined)[]): string[] {
  const haystack = texts.filter(Boolean).join(" ");
  return SOCIAL_CATEGORIES.filter((category) =>
    new RegExp(`\\b${category}\\b`, "i").test(haystack),
  );
}

export function normalizeCategory(value: unknown): string | null {
  const text = cleanText(value);
  if (!text) return null;
  const key = text.toLowerCase().trim();
  return CATEGORY_VOCAB[key] ?? text.split(",")[0]!.trim();
}

export function detectGender(...texts: (string | null | undefined)[]): string | null {
  const haystack = texts.filter(Boolean).join(" ").toLowerCase();
  if (/\bwomen\b|\bwoman\b|\bgirl\b|\bfemale\b|\bmahila\b/.test(haystack)) return "female";
  if (/\bmen only\b|\bmale only\b/.test(haystack)) return "male";
  return null;
}

/** FNV-1a hash — stable across runs so unchanged schemes are not re-embedded. */
export function contentHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function pick(record: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    const value = record[key];
    if (value != null && String(value).trim() !== "") return value;
  }
  return null;
}

const SECTION_ALIASES: Record<string, string> = {
  details: "description",
  description: "description",
  benefits: "benefits",
  eligibility: "eligibility",
  "application process": "applicationProcess",
  "how to apply": "applicationProcess",
  "documents required": "documents",
  documents: "documents",
};

/**
 * Apify's website crawler returns one markdown blob per MyScheme page.
 * This lifts the page's headed sections into the flat fields the normalizer expects,
 * copying published text verbatim — nothing is inferred or invented.
 */
export function flattenCrawlerRecord(record: Record<string, unknown>): Record<string, unknown> {
  const markdown = cleanText(record["markdown"] ?? record["text"]);
  if (!markdown) return record;
  const metadata = (record["metadata"] ?? {}) as Record<string, unknown>;

  const sections: Record<string, string[]> = {};
  let current: string | null = null;
  const intro: string[] = [];
  let title: string | null = null;

  for (const rawLine of markdown.split("\n")) {
    const heading = rawLine.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const label = heading[2]!.replace(/[*_`]/g, "").trim();
      if (heading[1]!.length === 1 && !title) {
        title = label;
        current = null;
        continue;
      }
      const key = SECTION_ALIASES[label.toLowerCase()];
      current = key ?? null;
      if (key && !sections[key]) sections[key] = [];
      continue;
    }
    if (current) sections[current]!.push(rawLine);
    else if (!title || intro.length < 60) intro.push(rawLine);
  }

  const section = (key: string) => cleanText(sections[key]?.join("\n"));
  return {
    ...record,
    title: title ?? cleanText(metadata["title"]),
    description:
      section("description") ?? cleanText(metadata["description"]) ?? cleanText(intro.join("\n")),
    benefits: section("benefits"),
    eligibility: section("eligibility"),
    applicationProcess: section("applicationProcess"),
    documents: section("documents"),
    keywords: metadata["keywords"] ?? null,
  };
}

/**
 * Maps one raw MyScheme/Apify record into the canonical scheme shape.
 * Returns null when the record has no usable name or source URL.
 */
export function normalizeMyschemeRecord(
  record: Record<string, unknown>,
  options: { source?: string; retrievedAt?: string } = {},
): NormalizedScheme | null {
  const flat = flattenCrawlerRecord(record);
  record = flat;
  const name = cleanText(pick(record, ["schemeName", "name", "title", "scheme_name"]));
  const sourceUrl = cleanText(
    pick(record, ["url", "sourceUrl", "source_url", "schemeUrl", "link", "loadedUrl"]),
  );
  if (!name || !sourceUrl) return null;
  // Only individual scheme pages carry publishable rules; listing pages are skipped.
  if (/myscheme\.gov\.in/.test(sourceUrl) && !/\/schemes\//.test(sourceUrl)) return null;

  const description = cleanText(
    pick(record, ["description", "details", "schemeDescription", "brief", "text"]),
  );
  const benefits = cleanText(pick(record, ["benefits", "benefit", "schemeBenefits"]));
  const eligibility = cleanText(
    pick(record, ["eligibility", "eligibilityCriteria", "eligibility_criteria", "whoCanApply"]),
  );
  const applicationProcess = cleanText(
    pick(record, ["applicationProcess", "application_process", "howToApply", "process"]),
  );
  const ministry = cleanText(
    pick(record, ["ministry", "department", "nodalMinistry", "nodal_ministry", "implementingAgency"]),
  );
  const category = normalizeCategory(
    pick(record, ["category", "schemeCategory", "categories", "sector"]),
  );
  const applicationUrl = cleanText(
    pick(record, ["applicationUrl", "application_url", "applyLink", "officialUrl"]),
  );
  const documents = toStringArray(
    pick(record, ["documents", "documentsRequired", "requiredDocuments", "documents_required"]),
  );
  const tags = toStringArray(pick(record, ["tags", "keywords"]));

  const ageText = cleanText(pick(record, ["ageCriteria", "age", "age_criteria"])) ?? eligibility;
  const incomeText =
    cleanText(pick(record, ["incomeCriteria", "income", "income_criteria"])) ?? eligibility;
  const stateText = cleanText(pick(record, ["state", "states", "location", "level"]));

  const age = parseAgeRange(ageText);
  const explicitStates = toStringArray(stateText).filter((value) =>
    INDIAN_STATES.some((state) => state.toLowerCase() === value.toLowerCase()),
  );
  const occupationField = toStringArray(pick(record, ["occupation", "occupations", "beneficiary"]));

  const retrievedAt = options.retrievedAt ?? new Date().toISOString();
  const normalized: NormalizedScheme = {
    slug: slugFromUrl(sourceUrl, name),
    source_url: sourceUrl,
    name,
    description,
    benefits,
    eligibility_text: eligibility,
    age_min: age.min,
    age_max: age.max,
    income_max: parseIncomeCeiling(incomeText),
    occupations:
      occupationField.length > 0
        ? detectOccupations(occupationField.join(" "))
        : detectOccupations(name, description, eligibility, tags.join(" ")),
    states: explicitStates.length > 0 ? explicitStates : detectStates(stateText, name, eligibility),
    social_categories: detectSocialCategories(eligibility, description),
    gender: detectGender(name, eligibility, description),
    documents,
    application_process: applicationProcess,
    application_url: applicationUrl,
    ministry,
    category,
    tags,
    raw: record,
    content_hash: "",
    source: options.source ?? "myscheme",
    is_verified: false,
    retrieved_at: retrievedAt,
  };

  normalized.content_hash = contentHash(
    [
      normalized.name,
      normalized.description,
      normalized.benefits,
      normalized.eligibility_text,
      normalized.application_process,
      normalized.documents.join("|"),
      normalized.category,
    ].join("~"),
  );

  return normalized;
}

/** Removes duplicates by slug, keeping the record with the most filled fields. */
export function dedupeSchemes(schemes: NormalizedScheme[]): NormalizedScheme[] {
  const byslug = new Map<string, NormalizedScheme>();
  const score = (scheme: NormalizedScheme) =>
    [
      scheme.description,
      scheme.benefits,
      scheme.eligibility_text,
      scheme.application_process,
      scheme.application_url,
      scheme.ministry,
      scheme.category,
    ].filter(Boolean).length +
    scheme.documents.length;

  for (const scheme of schemes) {
    const existing = byslug.get(scheme.slug);
    if (!existing || score(scheme) > score(existing)) byslug.set(scheme.slug, scheme);
  }
  return [...byslug.values()];
}

/** Human-facing value: never fabricate, say UNKNOWN instead. */
export function orUnknown(value: string | null | undefined): string {
  return value && value.trim() ? value : UNKNOWN;
}

/** The text block that gets embedded for retrieval. */
export function embeddingText(scheme: NormalizedScheme | Record<string, unknown>): string {
  const s = scheme as NormalizedScheme;
  return [
    s.name,
    s.category ? `Category: ${s.category}` : "",
    s.ministry ? `Ministry: ${s.ministry}` : "",
    s.states.length ? `States: ${s.states.join(", ")}` : "States: All India",
    s.description ?? "",
    s.benefits ? `Benefits: ${s.benefits}` : "",
    s.eligibility_text ? `Eligibility: ${s.eligibility_text}` : "",
    s.documents.length ? `Documents: ${s.documents.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 6000);
}