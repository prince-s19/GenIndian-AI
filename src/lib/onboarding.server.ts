import { getLanguage, type LanguageCode } from "@/config/languages";
import { resolveLLMProvider } from "@/lib/providers/llm.server";
import { resolveTtsProvider } from "@/lib/providers/speech.server";

/** Translates a short English line into the citizen's language (falls back to English). */
export async function localize(english: string, language: LanguageCode): Promise<string> {
  if (language === "en-IN") return english;
  try {
    const translated = await resolveLLMProvider().complete([
      {
        role: "system",
        content: `Translate the sentence into spoken, friendly ${getLanguage(language).englishLabel}. Keep names and numbers as they are. Reply with the translation only, no quotes.`,
      },
      { role: "user", content: english },
    ]);
    if (translated.trim()) return translated.trim();
  } catch {
    // Never stall the conversation on a translation failure.
  }
  return english;
}

export interface SpokenLine {
  text: string;
  audioBase64: string | null;
  mimeType: string | null;
}

/** Translates and speaks a short line, always returning readable text. */
export async function speakLocalized(
  english: string,
  language: LanguageCode,
): Promise<SpokenLine> {
  const text = await localize(english, language);
  try {
    const audio = await resolveTtsProvider().synthesize(text, language);
    return { text, audioBase64: audio.audioBase64, mimeType: audio.mimeType };
  } catch {
    return { text, audioBase64: null, mimeType: null };
  }
}