import type { TranslationRequest, WordSense, WordSenses } from "./types.js";

/** More meanings than this stop being a quick choice and become a dictionary page. */
export const MAX_SENSES = 5;

/**
 * The studied language and the native one a card's meanings are labelled in. None when the
 * caller did not ask for meanings, or the learner has no native language or no studied one.
 */
export function senseLabelLangs(
  request: Pick<TranslationRequest, "sourceLang" | "targetLangs" | "nativeLang" | "offerSenses">,
): { learning: string; native: string } | undefined {
  const { sourceLang, targetLangs, nativeLang } = request;
  if (request.offerSenses !== true || !nativeLang) return undefined;
  const learning = sourceLang !== nativeLang ? sourceLang : targetLangs.find((lang) => lang !== nativeLang);
  return learning ? { learning, native: nativeLang } : undefined;
}

const key = (text: string) => text.trim().toLocaleLowerCase();

function isSense(value: unknown): value is WordSense {
  if (typeof value !== "object" || value === null) return false;
  const { anchor, learning, native } = value as Record<string, unknown>;
  return [anchor, learning, native].every((field) => typeof field === "string" && field.trim().length > 0);
}

/**
 * The meanings as a card shows them: the card's own sense first, so the client can mark it.
 * Nothing when the word has one meaning, or when the card's sense is not in the list —
 * marking the wrong chip as current would be worse than offering no choice.
 */
export function normalizeSenses(
  raw: unknown,
  primary: string | undefined,
  langs: { learning: string; native: string },
): WordSenses | undefined {
  if (!Array.isArray(raw) || primary === undefined) return undefined;
  const seen = new Set<string>();
  const items: WordSense[] = [];
  for (const item of raw) {
    if (!isSense(item)) continue;
    const sense = { anchor: item.anchor.trim(), learning: item.learning.trim(), native: item.native.trim() };
    // Two senses with the same labels look like one chip twice.
    const keys = [`a:${key(sense.anchor)}`, `l:${key(sense.learning)}|${key(sense.native)}`];
    if (keys.some((k) => seen.has(k))) continue;
    for (const k of keys) seen.add(k);
    items.push(sense);
  }
  const current = items.findIndex((sense) => key(sense.anchor) === key(primary));
  if (current < 0) return undefined;
  const ordered = [items[current], ...items.filter((_, index) => index !== current)].slice(0, MAX_SENSES);
  return ordered.length > 1 ? { learningLang: langs.learning, nativeLang: langs.native, items: ordered } : undefined;
}
