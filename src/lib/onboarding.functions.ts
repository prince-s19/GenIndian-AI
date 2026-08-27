import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DEFAULT_LANGUAGE, isSupportedLanguage, type LanguageCode } from "@/config/languages";

const languageSchema = z
  .string()
  .refine(isSupportedLanguage, "Unsupported language")
  .default(DEFAULT_LANGUAGE);

export const ONBOARDING_FIELDS = [
  "full_name",
  "age",
  "gender",
  "occupation",
  "annual_income",
  "state",
] as const;

export type OnboardingField = (typeof ONBOARDING_FIELDS)[number];

/** The spoken question for each field, in plain English (translated at runtime). */
export const ONBOARDING_QUESTIONS: Record<OnboardingField, string> = {
  full_name: "First, what is your name?",
  age: "How old are you?",
  gender: "Are you a man, a woman, or something else?",
  occupation: "What work do you do?",
  annual_income: "Roughly how much does your family earn in a year?",
  state: "Which state do you live in?",
};

const fieldSchema = z.enum(ONBOARDING_FIELDS);

/** Localises a short onboarding question and speaks it in the citizen's language. */
export const askOnboardingQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { field: OnboardingField; language: string }) =>
    z.object({ field: fieldSchema, language: languageSchema }).parse(input),
  )
  .handler(async ({ data }) => {
    const { speakLocalized } = await import("@/lib/onboarding.server");
    return speakLocalized(
      ONBOARDING_QUESTIONS[data.field],
      data.language as LanguageCode,
    );
  });

/** Speaks any short confirmation line (e.g. "I saved your profile") in the citizen's language. */
export const speakOnboardingLine = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { text: string; language: string }) =>
    z.object({ text: z.string().min(1).max(300), language: languageSchema }).parse(input),
  )
  .handler(async ({ data }) => {
    const { speakLocalized } = await import("@/lib/onboarding.server");
    return speakLocalized(data.text, data.language as LanguageCode);
  });

export interface OnboardingAnswer {
  transcript: string;
  language: LanguageCode;
  field: OnboardingField;
  value: string | number | null;
  saved: boolean;
  /** Spoken confirmation, or a gentle retry prompt when the answer was unclear. */
  confirmation: { text: string; audioBase64: string | null; mimeType: string | null };
  retry: boolean;
}

/** Listens to one spoken answer, understands it, and stores it on the citizen profile. */
export const submitOnboardingAnswer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: FormData) => {
    if (!(input instanceof FormData)) throw new Error("Expected form data");
    return input;
  })
  .handler(async ({ data, context }): Promise<OnboardingAnswer> => {
    const { resolveSttProvider } = await import("@/lib/providers/speech.server");
    const { resolveLLMProvider } = await import("@/lib/providers/llm.server");
    const { speakLocalized } = await import("@/lib/onboarding.server");

    const field = fieldSchema.parse(String(data.get("field")));
    let language = languageSchema.parse(
      String(data.get("language") ?? DEFAULT_LANGUAGE),
    ) as LanguageCode;
    const audio = data.get("audio");
    let transcript = String(data.get("text") ?? "").trim();

    if (!transcript && audio instanceof Blob) {
      const heard = await resolveSttProvider().transcribe(audio, language);
      transcript = heard.text;
      language = heard.language;
    }
    if (!transcript) {
      return {
        transcript: "",
        language,
        field,
        value: null,
        saved: false,
        retry: true,
        confirmation: await speakLocalized(
          `Sorry, I did not hear you clearly. ${ONBOARDING_QUESTIONS[field]}`,
          language,
        ),
      };
    }

    const extracted = await resolveLLMProvider().completeJson<{ value: string | number | null }>(
      [
        {
          role: "system",
          content: [
            "You pull one single fact out of what an Indian citizen just said. Reply as {\"value\": ...}.",
            field === "age" || field === "annual_income"
              ? "value must be a plain number, or null when they did not say it. Convert spoken amounts: 'two lakh' = 200000, 'fifty thousand' = 50000."
              : field === "gender"
                ? "value must be exactly male, female or other, or null."
                : "value must be a short string in English script, or null when they did not say it.",
            `The fact wanted is: ${field.replace("_", " ")}.`,
          ].join(" "),
        },
        { role: "user", content: transcript },
      ],
      { value: null },
    );

    let value = extracted.value;
    if (field === "age" || field === "annual_income") {
      const numeric = Number(value);
      value = Number.isFinite(numeric) && numeric > 0 ? numeric : null;
    } else if (typeof value === "string") {
      value = value.trim().slice(0, 80) || null;
    }

    let saved = false;
    if (value !== null && value !== "") {
      const { error } = await context.supabase.from("profiles").upsert(
        {
          id: context.userId,
          [field]: value,
          preferred_language: language,
        } as never,
        { onConflict: "id" },
      );
      saved = !error;
    }

    const label = field.replace("_", " ");
    const confirmation = await speakLocalized(
      saved
        ? `Got it. I saved your ${label} as ${value}.`
        : `Sorry, I did not catch that. ${ONBOARDING_QUESTIONS[field]}`,
      language,
    );

    return { transcript, language, field, value, saved, retry: !saved, confirmation };
  });

/** The citizen's stored profile, used to skip questions already answered. */
export const getMyProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("profiles")
      .select("full_name, age, gender, occupation, annual_income, state, preferred_language")
      .eq("id", context.userId)
      .maybeSingle();
    return { profile: data ?? null };
  });
