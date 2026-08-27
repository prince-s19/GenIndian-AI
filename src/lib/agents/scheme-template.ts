import type { EligibilityAssessment } from "./eligibility";

/**
 * One fixed shape for every scheme answer, so the screen, Telegram and the
 * audio guide always speak the same sections in the same order.
 */
export const SCHEME_SECTIONS = [
  "What this scheme gives",
  "Who can get it",
  "Papers to keep ready",
  "How to apply",
  "Where to get help nearby",
] as const;

const UNKNOWN_NOTE = "Not published officially — ask at your nearest service centre.";

function value(text: string | null | undefined): string {
  const trimmed = (text ?? "").trim();
  return trimmed && trimmed !== "UNKNOWN" ? trimmed : UNKNOWN_NOTE;
}

function verdictLabel(verdict: EligibilityAssessment["verdict"]): string {
  switch (verdict) {
    case "eligible":
      return "You appear eligible";
    case "likely_eligible":
      return "You are likely eligible";
    case "not_eligible":
      return "You do not appear eligible";
    default:
      return "Eligibility needs a few more details";
  }
}

/** Renders a single scheme in the standard section order. */
export function formatSchemeBlock(entry: EligibilityAssessment, index: number): string {
  const documents = entry.scheme.documents.length
    ? entry.scheme.documents.slice(0, 8).map((doc) => `   - ${doc}`).join("\n")
    : `   - ${UNKNOWN_NOTE}`;
  const missing = entry.missingFields.length
    ? `   Still needed from you: ${entry.missingFields.join(", ")}`
    : "";
  return [
    `${index + 1}. ${entry.scheme.name}`,
    `   Status: ${verdictLabel(entry.verdict)}`,
    `   ${SCHEME_SECTIONS[0]}: ${value(entry.scheme.benefits)}`,
    `   ${SCHEME_SECTIONS[1]}: ${value(entry.scheme.eligibility_text)}`,
    `   ${SCHEME_SECTIONS[2]}:`,
    documents,
    `   ${SCHEME_SECTIONS[3]}: ${value(entry.scheme.application_process)}`,
    `   Official page: ${entry.scheme.source_url}`,
    missing,
  ]
    .filter(Boolean)
    .join("\n");
}

/** The full standard summary shared on screen and in Telegram. */
export function formatSchemeSummary(entries: EligibilityAssessment[]): string {
  const blocks = entries.map(formatSchemeBlock);
  return [
    "GenIndian AI — your scheme summary",
    "",
    ...(blocks.length
      ? blocks
      : ["No matching scheme yet. Tell me a little more about yourself and I will check again."]),
    "",
    `${SCHEME_SECTIONS[4]}: your nearest CSC / e-Sevai Maiyam centre — the map links are sent with this summary.`,
    "A 2-minute audio guide of this summary is shared with you as well.",
    "Eligibility was checked against official published rules. Always confirm at the official portal or your nearest service centre.",
  ].join("\n");
}
/**
 * Version of the response template above. Bump this whenever SCHEME_SECTIONS,
 * the block layout or the audio-guide section order changes, so answers stored
 * in history can be reproduced with the exact formatting they were built with.
 */
export const SCHEME_TEMPLATE_VERSION = "scheme-template@1";
