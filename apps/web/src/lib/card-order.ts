// A card reads native translation → meaning → the other languages.
export function splitNative<T extends { lang: string }>(
  items: T[],
  nativeLang: string | undefined,
): { native: T | null; others: T[] } {
  const native = (nativeLang && items.find((item) => item.lang === nativeLang)) || null;
  return { native, others: native ? items.filter((item) => item !== native) : items };
}

// A word typed in the native language has no native translation: its answer is the language being learned.
export function splitAnswer<T extends { lang: string }>(
  items: T[],
  nativeLang: string | undefined,
  learningLangs: readonly string[] | undefined,
): { answer: T[]; rest: T[] } {
  const { native, others } = splitNative(items, nativeLang);
  if (native) return { answer: [native], rest: others };
  const learning = (learningLangs ?? []).flatMap((lang) => items.filter((item) => item.lang === lang));
  if (learning.length === 0) return { answer: items, rest: [] };
  return { answer: learning, rest: items.filter((item) => !learning.includes(item)) };
}

/** The language that answers a word: native for a studied word, the first studied language for a native one. */
function leadLang(sourceLang: string, nativeLang: string, learningLangs: readonly string[]): string | undefined {
  return sourceLang !== nativeLang ? nativeLang : learningLangs.find((lang) => lang !== sourceLang);
}

/**
 * The translate card's lead: the one translation that answers the word, set at the top with its synonyms.
 * The server's quick answer is in the same language, so the quick and the final translation share one place.
 */
export function splitLead<T extends { lang: string; text: string }>(
  items: T[],
  sourceLang: string,
  nativeLang: string | undefined,
  learningLangs: readonly string[] | undefined,
): { lead: T | null; rest: T[] } {
  const lang = nativeLang ? leadLang(sourceLang, nativeLang, learningLangs ?? []) : undefined;
  const lead = items.find((item) => item.lang === lang && item.text.trim() !== "") ?? null;
  return { lead, rest: lead ? items.filter((item) => item !== lead) : items };
}

/**
 * The review answer's native block folds like a studied language's: the meaning stays in view and the longer note
 * about the word waits behind "Show more". Without a meaning the note's explanation leads and only its examples fold.
 */
export function nativeFold(
  meaning: string | null,
  usage: { explanation: string; examples: readonly unknown[] } | null,
): { lead: "meaning" | "usage" | null; hasMore: boolean } {
  if (meaning) return { lead: "meaning", hasMore: usage !== null };
  if (usage) return { lead: "usage", hasMore: usage.examples.length > 0 };
  return { lead: null, hasMore: false };
}
