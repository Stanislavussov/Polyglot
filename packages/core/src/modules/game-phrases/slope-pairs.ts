export type PairLevel = "A1" | "A2" | "B1" | "B2" | "C1";
export const PAIR_LEVELS: readonly PairLevel[] = ["A1", "A2", "B1", "B2", "C1"];

/** What a ride trains: a particle and the verbs it goes with, or a word and its partners. */
export const PAIR_KINDS = ["phrasal", "collocation"] as const;
export type PairKind = (typeof PAIR_KINDS)[number];

/** Two words English keeps together. */
export interface WordPair {
  id: string;
  kind: PairKind;
  level: PairLevel;
  before: string;
  /** The right word first; none of the others may fit the meaning. Pairs with the same right word are a family. */
  words: readonly [string, ...string[]];
  after: string;
  /** A sentence with the pair in it, the one the recording says. */
  example: string;
  /** By language code, English included: that one is a plain explanation. */
  meanings: Readonly<Record<string, string>>;
}

/** The word a whole family shares: the skier holds it and catches its partners. */
export const headOf = (pair: WordPair): string => pair.words[0];

export const fullPair = ({ before, words, after }: WordPair): string =>
  [before, words[0], after].filter(Boolean).join(" ");

/** What is written on the lantern: the partner alone. */
export const partnerOf = ({ kind, before, after }: WordPair): string => (kind === "phrasal" ? before : after);

export const meaningOf = (pair: WordPair, lang: string): { lang: string; text: string } =>
  pair.meanings[lang] ? { lang, text: pair.meanings[lang] } : { lang: "en", text: pair.meanings.en ?? "" };
