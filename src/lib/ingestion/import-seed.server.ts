import { supabaseAdmin } from "@/integrations/supabase/client.server";
import seedCsv from "@/data/seed-schemes-detailed.csv?raw";
import { contentHash } from "./normalize";

/**
 * Imports the curated seed catalogue.
 *
 * These rows are a starting point, never authoritative evidence: they land as
 * seeds awaiting official enrichment, and existing verified text is never
 * overwritten by them. Nothing here is generated — every value comes from the
 * curated file.
 */

export interface SeedImportSummary {
  parsed: number;
  inserted: number;
  enriched: number;
  untouched: number;
}

/** Minimal RFC4180 parser: the file has quoted commas and newlines. */
function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i]!;
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false;
      } else cell += char;
      continue;
    }
    if (char === '"') quoted = true;
    else if (char === ",") { row.push(cell); cell = ""; }
    else if (char === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += char;
  }
  if (cell.length > 0 || row.length > 0) { row.push(cell); rows.push(row); }

  const header = rows.shift() ?? [];
  return rows
    .filter((cells) => cells.some((value) => value.trim().length > 0))
    .map((cells) => Object.fromEntries(header.map((key, index) => [key.trim(), (cells[index] ?? "").trim()])));
}

function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function tokens(value: string): Set<string> {
  return new Set(normalizeName(value).split(" ").filter((word) => word.length > 2));
}

function similarity(a: string, b: string): number {
  const left = tokens(a);
  const right = tokens(b);
  if (left.size === 0 || right.size === 0) return 0;
  let hits = 0;
  for (const word of left) if (right.has(word)) hits += 1;
  return hits / Math.max(left.size, right.size);
}

function splitDocuments(value: string): string[] {
  return value
    .split(/[;\n]|,(?![^(]*\))/g)
    .map((item) => item.replace(/^[-•\s]+/, "").trim())
    .filter((item) => item.length > 2)
    .slice(0, 12);
}

function slugify(name: string): string {
  return `seed-${normalizeName(name).replace(/\s+/g, "-")}`.slice(0, 90);
}

export async function importDetailedSeedSchemes(): Promise<SeedImportSummary> {
  const records = parseCsv(seedCsv);
  const summary: SeedImportSummary = {
    parsed: records.length,
    inserted: 0,
    enriched: 0,
    untouched: 0,
  };

  const { data: existingRows, error } = await supabaseAdmin
    .from("schemes")
    .select(
      "id, slug, name, description, benefits, eligibility_text, documents, application_process, application_url, source_url, is_verified, states, category, government_level",
    );
  if (error) throw new Error(`Could not read schemes: ${error.message}`);
  const existing = existingRows ?? [];

  for (const record of records) {
    const name = record["name"] ?? "";
    if (!name) continue;

    const match = existing
      .map((row) => ({ row, score: similarity(name, row.name) }))
      .sort((a, b) => b.score - a.score)
      .find((candidate) => candidate.score >= 0.55)?.row;

    const state = record["state"] && record["state"] !== "India" ? [record["state"]] : [];
    const documents = splitDocuments(record["required_documents"] ?? "");
    const curated = {
      description: record["description"] ?? "",
      benefits: record["benefits"] ?? "",
      eligibility_text: record["eligibility"] ?? "",
      application_process: record["application_process"] ?? "",
      category: record["category"] ?? null,
      government_level: record["government_level"] ?? null,
    };

    if (!match) {
      const { error: insertError } = await supabaseAdmin.from("schemes").insert({
        slug: slugify(name),
        name,
        source_url: record["official_source_url"] || "https://www.myscheme.gov.in/",
        source: "curated-seed",
        is_seed: true,
        is_verified: false,
        verification_status: "PENDING_OFFICIAL_ENRICHMENT",
        documents,
        states: state,
        content_hash: contentHash(`${name}~${curated.description}`),
        ...curated,
      } as never);
      if (insertError) throw new Error(`Insert failed for ${name}: ${insertError.message}`);
      summary.inserted += 1;
      continue;
    }

    // Only fill gaps. Official enrichment always outranks the curated file.
    const patch: Record<string, unknown> = {};
    const fill = (field: keyof typeof curated, current: unknown) => {
      const value = curated[field];
      if (!value) return;
      const stored = typeof current === "string" ? current.trim() : "";
      if (stored.length === 0 || (!match.is_verified && value.length > stored.length + 40)) {
        patch[field] = value;
      }
    };
    fill("description", match.description);
    fill("benefits", match.benefits);
    fill("eligibility_text", match.eligibility_text);
    fill("application_process", match.application_process);
    if (!match.category && curated.category) patch["category"] = curated.category;
    if (!match.government_level && curated.government_level) {
      patch["government_level"] = curated.government_level;
    }
    if ((match.documents ?? []).length === 0 && documents.length > 0) patch["documents"] = documents;
    if ((match.states ?? []).length === 0 && state.length > 0) patch["states"] = state;
    patch["is_seed"] = true;

    if (Object.keys(patch).length === 0) {
      summary.untouched += 1;
      continue;
    }
    const { error: updateError } = await supabaseAdmin
      .from("schemes")
      .update(patch as never)
      .eq("id", match.id);
    if (updateError) throw new Error(`Update failed for ${name}: ${updateError.message}`);
    summary.enriched += 1;
  }

  return summary;
}