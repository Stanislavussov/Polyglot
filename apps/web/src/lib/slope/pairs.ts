export type PairLevel = "A2" | "B1" | "B2";
export const PAIR_LEVELS: readonly PairLevel[] = ["A2", "B1", "B2"];

/** The skier trains phrasal verbs and chooses the particle; the skateboarder trains collocations and chooses the partner word. */
export type PairKind = "phrasal" | "collocation";

/** Two words English keeps together, with one of them asked for. */
export interface WordPair {
  id: string;
  kind: PairKind;
  level: PairLevel;
  before: string;
  /** The right word first. The other two must not fit the meaning. */
  words: readonly [string, string, string];
  after: string;
  /** A sentence with the pair in it, the one the recording says. */
  example: string;
  /** By language code, English included: that one is a plain explanation. */
  meanings: Readonly<Record<string, string>>;
}

export const fullPair = ({ before, words, after }: WordPair): string =>
  [before, words[0], after].filter(Boolean).join(" ");

export const meaningOf = (pair: WordPair, lang: string): { lang: string; text: string } =>
  pair.meanings[lang] ? { lang, text: pair.meanings[lang] } : { lang: "en", text: pair.meanings.en ?? "" };
