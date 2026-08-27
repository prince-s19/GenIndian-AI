export type LanguageCode =
  | "en-IN"
  | "hi-IN"
  | "bn-IN"
  | "ta-IN"
  | "te-IN"
  | "kn-IN"
  | "ml-IN"
  | "mr-IN"
  | "gu-IN"
  | "pa-IN"
  | "od-IN";

export interface LanguageConfig {
  code: LanguageCode;
  label: string;
  englishLabel: string;
  sarvamCode: string;
  speechHint: string;
}

export const SUPPORTED_LANGUAGES: LanguageConfig[] = [
  {
    code: "en-IN",
    label: "English",
    englishLabel: "English",
    sarvamCode: "en-IN",
    speechHint: "Speak",
  },
  {
    code: "ta-IN",
    label: "தமிழ்",
    englishLabel: "Tamil",
    sarvamCode: "ta-IN",
    speechHint: "பேசுங்கள்",
  },
  {
    code: "hi-IN",
    label: "हिन्दी",
    englishLabel: "Hindi",
    sarvamCode: "hi-IN",
    speechHint: "बोलिए",
  },
  {
    code: "te-IN",
    label: "తెలుగు",
    englishLabel: "Telugu",
    sarvamCode: "te-IN",
    speechHint: "మాట్లాడండి",
  },
  {
    code: "bn-IN",
    label: "বাংলা",
    englishLabel: "Bengali",
    sarvamCode: "bn-IN",
    speechHint: "বলুন",
  },
  {
    code: "kn-IN",
    label: "ಕನ್ನಡ",
    englishLabel: "Kannada",
    sarvamCode: "kn-IN",
    speechHint: "ಮಾತನಾಡಿ",
  },
  {
    code: "ml-IN",
    label: "മലയാളം",
    englishLabel: "Malayalam",
    sarvamCode: "ml-IN",
    speechHint: "സംസാരിക്കൂ",
  },
  {
    code: "mr-IN",
    label: "मराठी",
    englishLabel: "Marathi",
    sarvamCode: "mr-IN",
    speechHint: "बोला",
  },
  {
    code: "gu-IN",
    label: "ગુજરાતી",
    englishLabel: "Gujarati",
    sarvamCode: "gu-IN",
    speechHint: "બોલો",
  },
  {
    code: "pa-IN",
    label: "ਪੰਜਾਬੀ",
    englishLabel: "Punjabi",
    sarvamCode: "pa-IN",
    speechHint: "ਬੋਲੋ",
  },
  {
    code: "od-IN",
    label: "ଓଡ଼ିଆ",
    englishLabel: "Odia",
    sarvamCode: "od-IN",
    speechHint: "କୁହନ୍ତୁ",
  },
];

export const DEFAULT_LANGUAGE: LanguageCode = "en-IN";

export function getLanguage(code: string | null | undefined): LanguageConfig {
  return (
    SUPPORTED_LANGUAGES.find((language) => language.code === code) ??
    SUPPORTED_LANGUAGES.find((language) => language.code === DEFAULT_LANGUAGE)!
  );
}

export function isSupportedLanguage(code: string): code is LanguageCode {
  return SUPPORTED_LANGUAGES.some((language) => language.code === code);
}

/**
 * Accepts anything a speech engine may report ("ta", "tam", "ta-IN", "or-IN",
 * "hi_IN") and returns a language we actually support, so the whole app can
 * switch instantly the moment the citizen changes tongue.
 */
export function normalizeLanguage(
  code: string | null | undefined,
  fallback: LanguageCode = DEFAULT_LANGUAGE,
): LanguageCode {
  if (!code) return fallback;
  const raw = code.trim().toLowerCase().replace("_", "-");
  if (isSupportedLanguage(raw)) return raw;
  const base = raw.split("-")[0] ?? raw;
  const aliases: Record<string, LanguageCode> = {
    en: "en-IN",
    eng: "en-IN",
    hi: "hi-IN",
    hin: "hi-IN",
    bn: "bn-IN",
    ben: "bn-IN",
    ta: "ta-IN",
    tam: "ta-IN",
    te: "te-IN",
    tel: "te-IN",
    kn: "kn-IN",
    kan: "kn-IN",
    ml: "ml-IN",
    mal: "ml-IN",
    mr: "mr-IN",
    mar: "mr-IN",
    gu: "gu-IN",
    guj: "gu-IN",
    pa: "pa-IN",
    pan: "pa-IN",
    or: "od-IN",
    od: "od-IN",
    ori: "od-IN",
    ory: "od-IN",
  };
  return aliases[base] ?? fallback;
}