import type { LanguageCode } from "@/config/languages";

/**
 * Everything we may learn about a citizen from natural speech.
 * Every field is optional — nothing is ever demanded as a form.
 */
export interface CitizenProfile {
  age?: number | undefined;
  gender?: "male" | "female" | "other" | undefined;
  occupation?: string | undefined;
  annualIncome?: number | undefined;
  state?: string | undefined;
  district?: string | undefined;
  socialCategory?: "SC" | "ST" | "OBC" | "General" | "EWS" | "Minority" | undefined;
  landHolding?: boolean | undefined;
  disability?: boolean | undefined;
  maritalStatus?: string | undefined;
  householdSize?: number | undefined;
  needs?: string[] | undefined;
}

export type ProfileField = keyof CitizenProfile;

export const PROFILE_FIELD_LABELS: Record<ProfileField, string> = {
  age: "age",
  gender: "gender",
  occupation: "work or occupation",
  annualIncome: "yearly family income",
  state: "state",
  district: "district",
  socialCategory: "social category",
  landHolding: "whether the family owns farm land",
  disability: "any disability",
  maritalStatus: "marital status",
  householdSize: "number of people in the household",
  needs: "what help is needed",
};

export function mergeProfile(
  base: CitizenProfile,
  update: Partial<CitizenProfile>,
): CitizenProfile {
  const merged: CitizenProfile = { ...base };
  for (const [key, value] of Object.entries(update) as [ProfileField, unknown][]) {
    if (value === null || value === undefined || value === "") continue;
    if (key === "needs") {
      const incoming = Array.isArray(value) ? (value as string[]) : [String(value)];
      merged.needs = Array.from(new Set([...(base.needs ?? []), ...incoming])).slice(0, 8);
      continue;
    }
    (merged as Record<string, unknown>)[key] = value;
  }
  return merged;
}

export function profileCompleteness(profile: CitizenProfile): number {
  const core: ProfileField[] = ["age", "gender", "occupation", "annualIncome", "state", "needs"];
  const filled = core.filter((field) => {
    const value = profile[field];
    return Array.isArray(value) ? value.length > 0 : value !== undefined;
  }).length;
  return Math.round((filled / core.length) * 100);
}

export interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
  language?: LanguageCode;
}