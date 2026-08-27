import { DEFAULT_LANGUAGE, isSupportedLanguage, type LanguageCode } from "./languages";

const KEY = "genindian.language";

/** The language the citizen picked is sticky: the whole UI and every answer use it. */
export function loadLanguage(): LanguageCode {
  if (typeof window === "undefined") return DEFAULT_LANGUAGE;
  const stored = window.localStorage.getItem(KEY);
  return stored && isSupportedLanguage(stored) ? stored : DEFAULT_LANGUAGE;
}

export function saveLanguage(language: LanguageCode): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, language);
}
