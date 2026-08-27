/** A scheme record after cleaning + normalization, ready for the database. */
export interface NormalizedScheme {
  slug: string;
  source_url: string;
  name: string;
  description: string | null;
  benefits: string | null;
  eligibility_text: string | null;
  age_min: number | null;
  age_max: number | null;
  income_max: number | null;
  occupations: string[];
  states: string[];
  social_categories: string[];
  gender: string | null;
  documents: string[];
  application_process: string | null;
  application_url: string | null;
  ministry: string | null;
  category: string | null;
  tags: string[];
  raw: Record<string, unknown>;
  content_hash: string;
  source: string;
  is_verified: boolean;
  retrieved_at: string;
}

/** Anything the official source does not provide is surfaced as UNKNOWN, never invented. */
export const UNKNOWN = "UNKNOWN";

export interface SchemeSourceResult {
  records: Record<string, unknown>[];
  source: string;
}

export interface GovernmentSchemeSource {
  readonly name: string;
  fetchSchemes(limit: number): Promise<SchemeSourceResult>;
}