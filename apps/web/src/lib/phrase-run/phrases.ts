export type RunLevel = "B1" | "B2" | "C1";
export const RUN_LEVELS: readonly RunLevel[] = ["B1", "B2", "C1"];

/** Plain text, or the three words of a gate with the right one first. */
export type PhrasePart = string | readonly [string, string, string];

export interface RunPhrase {
  id: string;
  level: RunLevel;
  /** 0 to 2: which stretch of the run it belongs to. */
  step: number;
  parts: readonly PhrasePart[];
  /** What the phrase means, by language code. */
  hints: Readonly<Record<string, string>>;
}

export const fullPhrase = (phrase: RunPhrase): string =>
  phrase.parts.map((part) => (typeof part === "string" ? part : part[0])).join("");

export interface PhraseGap {
  /** The place of the gap among the phrase's parts. */
  part: number;
  words: readonly [string, string, string];
}

export const phraseGaps = (phrase: RunPhrase): PhraseGap[] =>
  phrase.parts.flatMap((words, part) => (typeof words === "string" ? [] : [{ part, words }]));
