/**
 * The language a meaning is previewed in on the card's button: the learner's own, read at a glance whichever way
 * they translate — the meaning's translation for a studied word, the telling hint for a native one. The word's own
 * language only when the card has no native one.
 */
export function previewLang(langs: readonly string[], nativeLang: string | undefined): string {
  return nativeLang && langs.includes(nativeLang) ? nativeLang : (langs[0] ?? "");
}
