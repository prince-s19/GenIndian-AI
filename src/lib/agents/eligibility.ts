import type { CitizenProfile, ProfileField } from "./profile";

export interface SchemeRecord {
  id: string;
  slug: string;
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
  source_url: string;
}

export type EligibilityVerdict = "eligible" | "likely_eligible" | "needs_info" | "not_eligible";

export interface RuleOutcome {
  rule: string;
  status: "pass" | "fail" | "unknown";
  detail: string;
  missingField?: ProfileField;
}

export interface EligibilityAssessment {
  scheme: SchemeRecord;
  verdict: EligibilityVerdict;
  score: number;
  rules: RuleOutcome[];
  missingFields: ProfileField[];
  failedReasons: string[];
}

/**
 * Deterministic, auditable eligibility rules. The LLM never decides eligibility —
 * it only explains the outcome of these rules in the citizen's language.
 */
export function assessEligibility(
  scheme: SchemeRecord,
  profile: CitizenProfile,
): EligibilityAssessment {
  const rules: RuleOutcome[] = [];

  // Age
  if (scheme.age_min !== null || scheme.age_max !== null) {
    const range = `${scheme.age_min ?? "any"}-${scheme.age_max ?? "any"} years`;
    if (profile.age === undefined) {
      rules.push({ rule: "age", status: "unknown", detail: `Age requirement: ${range}`, missingField: "age" });
    } else if (
      (scheme.age_min !== null && profile.age < scheme.age_min) ||
      (scheme.age_max !== null && profile.age > scheme.age_max)
    ) {
      rules.push({ rule: "age", status: "fail", detail: `Age ${profile.age} is outside ${range}` });
    } else {
      rules.push({ rule: "age", status: "pass", detail: `Age ${profile.age} fits ${range}` });
    }
  }

  // Income ceiling
  if (scheme.income_max !== null) {
    const ceiling = `Rs. ${scheme.income_max.toLocaleString("en-IN")} per year`;
    if (profile.annualIncome === undefined) {
      rules.push({
        rule: "income",
        status: "unknown",
        detail: `Income limit: ${ceiling}`,
        missingField: "annualIncome",
      });
    } else if (profile.annualIncome > scheme.income_max) {
      rules.push({ rule: "income", status: "fail", detail: `Family income is above ${ceiling}` });
    } else {
      rules.push({ rule: "income", status: "pass", detail: `Family income is within ${ceiling}` });
    }
  }

  // Occupation
  if (scheme.occupations.length > 0) {
    const expected = scheme.occupations.map((value) => value.toLowerCase());
    if (!profile.occupation) {
      rules.push({
        rule: "occupation",
        status: "unknown",
        detail: `Meant for: ${scheme.occupations.join(", ")}`,
        missingField: "occupation",
      });
    } else if (expected.some((value) => profile.occupation!.toLowerCase().includes(value))) {
      rules.push({ rule: "occupation", status: "pass", detail: `Work matches ${profile.occupation}` });
    } else {
      rules.push({
        rule: "occupation",
        status: "fail",
        detail: `Meant for ${scheme.occupations.join(", ")}, not ${profile.occupation}`,
      });
    }
  }

  // State (empty list = all-India scheme)
  if (scheme.states.length > 0) {
    if (!profile.state) {
      rules.push({
        rule: "state",
        status: "unknown",
        detail: `Available in: ${scheme.states.join(", ")}`,
        missingField: "state",
      });
    } else if (
      scheme.states.some((state) => state.toLowerCase() === profile.state!.toLowerCase())
    ) {
      rules.push({ rule: "state", status: "pass", detail: `Available in ${profile.state}` });
    } else {
      rules.push({
        rule: "state",
        status: "fail",
        detail: `Only for ${scheme.states.join(", ")}`,
      });
    }
  }

  // Gender
  if (scheme.gender) {
    if (!profile.gender) {
      rules.push({
        rule: "gender",
        status: "unknown",
        detail: `Meant for ${scheme.gender} applicants`,
        missingField: "gender",
      });
    } else if (profile.gender === scheme.gender) {
      rules.push({ rule: "gender", status: "pass", detail: `Meant for ${scheme.gender} applicants` });
    } else {
      rules.push({
        rule: "gender",
        status: "fail",
        detail: `This scheme is only for ${scheme.gender} applicants`,
      });
    }
  }

  // Social category
  if (scheme.social_categories.length > 0) {
    if (!profile.socialCategory) {
      rules.push({
        rule: "social_category",
        status: "unknown",
        detail: `For categories: ${scheme.social_categories.join(", ")}`,
        missingField: "socialCategory",
      });
    } else if (scheme.social_categories.includes(profile.socialCategory)) {
      rules.push({
        rule: "social_category",
        status: "pass",
        detail: `${profile.socialCategory} category is covered`,
      });
    } else {
      rules.push({
        rule: "social_category",
        status: "fail",
        detail: `Only for ${scheme.social_categories.join(", ")} categories`,
      });
    }
  }

  const failed = rules.filter((rule) => rule.status === "fail");
  const unknown = rules.filter((rule) => rule.status === "unknown");
  const passed = rules.filter((rule) => rule.status === "pass");

  let verdict: EligibilityVerdict;
  if (failed.length > 0) verdict = "not_eligible";
  else if (rules.length === 0) verdict = "likely_eligible";
  else if (unknown.length === 0) verdict = "eligible";
  else if (passed.length > 0) verdict = "likely_eligible";
  else verdict = "needs_info";

  const total = rules.length || 1;
  const score =
    verdict === "not_eligible"
      ? 0
      : Math.round(((passed.length + unknown.length * 0.4) / total) * 100);

  return {
    scheme,
    verdict,
    score,
    rules,
    missingFields: Array.from(
      new Set(unknown.map((rule) => rule.missingField).filter(Boolean) as ProfileField[]),
    ),
    failedReasons: failed.map((rule) => rule.detail),
  };
}

const VERDICT_ORDER: Record<EligibilityVerdict, number> = {
  eligible: 0,
  likely_eligible: 1,
  needs_info: 2,
  not_eligible: 3,
};

export function rankAssessments(
  assessments: EligibilityAssessment[],
  relevance: Map<string, number> = new Map(),
): EligibilityAssessment[] {
  return [...assessments].sort((a, b) => {
    const verdictDiff = VERDICT_ORDER[a.verdict] - VERDICT_ORDER[b.verdict];
    if (verdictDiff !== 0) return verdictDiff;
    const relevanceDiff =
      (relevance.get(b.scheme.id) ?? 0) - (relevance.get(a.scheme.id) ?? 0);
    if (Math.abs(relevanceDiff) > 0.01) return relevanceDiff;
    return b.score - a.score;
  });
}

/**
 * The next single question worth asking: the missing field that unlocks the
 * most candidate schemes. Returns null when nothing more is needed.
 */
export function nextMissingField(assessments: EligibilityAssessment[]): ProfileField | null {
  // When one scheme clearly leads, ask only what THAT scheme's rules need —
  // a citizen should never be quizzed on criteria their scheme does not use.
  const candidates =
    assessments.length > 1 &&
    assessments[0] !== undefined &&
    assessments[1] !== undefined &&
    assessments[0].score - assessments[1].score >= 15
      ? [assessments[0]]
      : assessments;
  const counts = new Map<ProfileField, number>();
  for (const assessment of candidates) {
    if (assessment.verdict === "not_eligible") continue;
    for (const field of assessment.missingFields) {
      counts.set(field, (counts.get(field) ?? 0) + 1);
    }
  }
  if (counts.size === 0) return null;
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
}

/** Fields a single scheme's own rules still need — used for focused follow-ups. */
export function missingFieldsForScheme(
  assessment: EligibilityAssessment | undefined,
): ProfileField[] {
  if (!assessment || assessment.verdict === "not_eligible") return [];
  return assessment.missingFields;
}