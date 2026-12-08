import type { TranslationRequest, WordSense, WordSenses } from "./types.js";

/** More meanings than this stop being a quick choice and become a dictionary page. */
export const MAX_SENSES = 5;

/**
 * The languages a meaning is shown in: first the one it is explained in — the learner's own, so every meaning reads
 * at a glance whatever word they look up — then the languages they study, each with that meaning's translation.
 * The word's own language explains it only when the learner's is unknown. None when the caller did not ask.
 */
export function senseLangs(
  request: Pick<TranslationRequest, "sourceLang" | "targetLangs" | "nativeLang" | "offerSenses">,
): string[] | undefined {
  if (request.offerSenses !== true) return undefined;
  const explainedIn = request.nativeLang ?? request.sourceLang;
  const translated = request.targetLangs.filter((lang) => lang !== explainedIn && lang !== request.sourceLang);
  return [explainedIn, ...translated].filter((lang, index, all) => all.indexOf(lang) === index);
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
  const ordered = [items[current], ...items.filter((_, index) => index !== current)].slice(0, MAX_SENSES);
  return ordered.length > 1 ? { langs: [...langs], items: ordered } : undefined;
}
