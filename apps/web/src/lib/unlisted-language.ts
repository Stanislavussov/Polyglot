// The server can name a language outside the learner's language list (an unsupported
// one it detected), and the list is the only place names and flags come from; the
// browser's locale data fills the gap so the learner never reads a bare ISO code.

export function unlistedLanguageName(code: string, displayLang: string): string {
  // One by one: given both at once, the browser takes the first locale it knows, even without this name in it.
  for (const locale of [displayLang, "en"]) {
    try {
      const name = new Intl.DisplayNames([locale], { type: "language", fallback: "none" }).of(code);
      if (name) return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
    } catch {
      // Not a locale or a code the browser takes.
    }
  }
  return code;
}

/** The lowercase country most associated with a language ("hr" → "hr", "cs" → "cz"), for its flag. */
export function languageCountry(code: string): string | null {
  try {
    return new Intl.Locale(code).maximize().region?.toLowerCase() ?? null;
  } catch {
    return null;
  }
}
