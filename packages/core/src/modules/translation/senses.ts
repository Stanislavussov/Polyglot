import type { TranslationRequest, WordSense, WordSenses } from "./types.js";

/** More meanings than this stop being a quick choice and become a dictionary page. */
export const MAX_SENSES = 5;

/**
 * Every language on the card, the word's own first: each meaning is explained in all of them.
 * None when the caller did not ask for meanings or the card has no other language.
 */
export function senseLangs(
  request: Pick<TranslationRequest, "sourceLang" | "targetLangs" | "offerSenses">,
): string[] | undefined {
  if (request.offerSenses !== true) return undefined;
  const langs = [request.sourceLang, ...request.targetLangs].filter((lang, index, all) => all.indexOf(lang) === index);
  return langs.length > 1 ? langs : undefined;
}

const key = (text: string) => text.trim().toLocaleLowerCase();

function toSense(value: unknown, langs: readonly string[]): WordSense | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { anchor, labels } = value as { anchor?: unknown; labels?: unknown };
  if (typeof anchor !== "string" || anchor.trim() === "" || typeof labels !== "object" || labels === null)
    return undefined;
  const picked: Record<string, string> = {};
  for (const lang of langs) {
    const label = (labels as Record<string, unknown>)[lang];
    // A meaning missing a language would show a hole in the row; it is dropped instead.
    if (typeof label !== "string" || label.trim() === "") return undefined;
    picked[lang] = label.trim();
  }
  return { anchor: anchor.trim(), labels: picked };
}

/**
 * The meanings as a card shows them: the card's own sense first, so the client can mark it.
 * A meaning whose translations all match the card's own is dropped: picking it would change nothing.
 * Nothing when the word has one meaning, or when the card's sense is not in the list —
 * marking the wrong option as current would be worse than offering no choice.
 */
export function normalizeSenses(
  raw: unknown,
  primary: string | undefined,
  langs: readonly string[],
): WordSenses | undefined {
  if (!Array.isArray(raw) || primary === undefined) return undefined;
  const seen = new Set<string>();
  const items: WordSense[] = [];
  for (const value of raw) {
    const sense = toSense(value, langs);
    if (!sense) continue;
    // Two senses with the same labels look like one option twice.
    const keys = [`a:${key(sense.anchor)}`, `l:${langs.map((lang) => key(sense.labels[lang] ?? "")).join("|")}`];
    if (keys.some((k) => seen.has(k))) continue;
    for (const k of keys) seen.add(k);
    items.push(sense);
  }
  const current = items.findIndex((sense) => key(sense.anchor) === key(primary));
  if (current < 0) return undefined;
  const own = items[current];
  // A meaning that translates exactly like the card's own changes nothing on the card, so it is no choice at all.
  const translations = (sense: WordSense) =>
    langs
      .slice(1)
      .map((lang) => key(sense.labels[lang] ?? ""))
      .join("|");
  const alternatives = items.filter((sense, index) => index !== current && translations(sense) !== translations(own));
  const ordered = [own, ...alternatives].slice(0, MAX_SENSES);
  return ordered.length > 1 ? { langs: [...langs], items: ordered } : undefined;
}
