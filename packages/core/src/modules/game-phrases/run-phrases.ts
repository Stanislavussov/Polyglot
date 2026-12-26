export type RunLevel = "A1" | "A2" | "B1" | "B2" | "C1";
export const RUN_LEVELS: readonly RunLevel[] = ["A1", "A2", "B1", "B2", "C1"];

/** What a phrase practises. The menu before a run lists them in this order. */
export const RUN_TOPICS = [
  "sentence",
  "phrasal",
  "irregular",
  "collocation",
  "preposition",
  "idiom",
  "confusing",
  "grammar",
] as const;
export type RunTopic = (typeof RUN_TOPICS)[number];

/** Plain text, or the three words of a gate with the right one first. */
export type PhrasePart = string | readonly [string, string, string];

export interface RunPhrase {
  id: string;
  level: RunLevel;
  /** 0 to 2: which stretch of the run it belongs to. */
  step: number;
  topic: RunTopic;
  parts: readonly PhrasePart[];
  /** What the phrase means, by language code. */
  hints: Readonly<Record<string, string>>;
}

export const phrasesFor = (
  phrases: readonly RunPhrase[],
  level: RunLevel,
  topics: readonly RunTopic[],
): readonly RunPhrase[] => phrases.filter((phrase) => phrase.level === level && topics.includes(phrase.topic));

export const fullPhrase = (phrase: RunPhrase): string =>
  phrase.parts.map((part) => (typeof part === "string" ? part : part[0])).join("");

export interface PhraseGap {
  /** The place of the gap among the phrase's parts. */
  part: number;
  words: readonly [string, string, string];
}

export const phraseGaps = (phrase: RunPhrase): PhraseGap[] =>
  phrase.parts.flatMap((words, part) => (typeof words === "string" ? [] : [{ part, words }]));

/** Written with a capital wherever they stand; every other word has one only because it begins a sentence. */
const ALWAYS_CAPITAL =
  /^(I|I'(m|d|ve|ll)|TV|English|(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)days?|Ann|Tom|London|Paris|Prague|Rome|Spain|Beatles)$/;

/** The words of a phrase one by one, as a dictionary writes them: no punctuation, no capital that only opens a sentence. */
export function phraseWords(text: string): string[] {
  let opens = true;
  return text.split(" ").map((token) => {
    const word = token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
    const plain = opens && !ALWAYS_CAPITAL.test(word) ? word.charAt(0).toLowerCase() + word.slice(1) : word;
    opens = /[.!?]$/.test(token);
    return plain;
  });
}
