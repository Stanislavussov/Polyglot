import { LEADS } from "../word-snake/items.js";

type Rule = readonly [RegExp, string];

/** What one language spells in two ways and says in one; French also keeps its last consonants to itself. */
const OF_LANGUAGE: Readonly<Record<string, readonly Rule[]>> = {
  en: [
    [/^(?:kn|gn)/, "n"],
    [/gh/g, ""],
  ],
  fr: [[/[tdsxzp]+$/, ""]],
  es: [[/ll/g, "y"]],
  pl: [
    [/rz/g, "z"],
    [/ch/g, "h"],
  ],
};

/**
 * Coarser than any language on purpose: voiced and voiceless consonants are one, vowels and "h" go. A word wrongly taken
 * for a homophone only gives its place to another trap, while a missed homophone would lay two right answers.
 */
const COMMON: readonly Rule[] = [
  [/ph/g, "f"],
  [/c(?=[eiy])/g, "s"],
  [/qu?|c|g/g, "k"],
  [/d/g, "t"],
  [/[bpv]/g, "f"],
  [/z/g, "s"],
  [/[бпв]/g, "ф"],
  [/[гґ]/g, "к"],
  [/д/g, "т"],
  [/[жщ]/g, "ш"],
  [/з/g, "с"],
  [/[aeiouywjhаеиоуыэюяієәөұүһьъ\s'’-]/g, ""],
  [/(.)\1+/gu, "$1"],
];

/** Two words of a language with the same key may sound the same: "sea" and "to see", "Rad" and "Rat", "vert" and "verre". */
export function soundKey(text: string, lang: string): string {
  const words = text
    .toLowerCase()
    .trim()
    .replace(/^(?:l|un)['’]/, "")
    .split(/\s+/);
  const bare = words.length > 1 && LEADS.has(words[0] ?? "") ? words.slice(1) : words;
  const plain = bare.join(" ").replace(/[ßç]/g, "s").replace(/ł/g, "l").normalize("NFD").replace(/\p{M}/gu, "");
  return [...(OF_LANGUAGE[lang] ?? []), ...COMMON].reduce((sound, [from, to]) => sound.replace(from, to), plain);
}
