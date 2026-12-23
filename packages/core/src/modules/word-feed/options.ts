import { shuffled } from "../word-snake/board.js";
import type { FeedItem, FeedOption } from "./session.js";

/** The right word and two traps: three fit side by side on a phone. */
const TRAPS = 2;

const MAX_WORDS = 4;
const MAX_LETTERS = 24;
/** A longer single word does not fit a third of a 390px screen at the smallest allowed type size. */
const MAX_WORD_LETTERS = 11;

export function fitsFeed(text: string): boolean {
  const words = text.trim().split(/\s+/);
  return (
    text.trim() !== "" &&
    words.length <= MAX_WORDS &&
    Array.from(text.trim()).length <= MAX_LETTERS &&
    words.every((word) => Array.from(word).length <= MAX_WORD_LETTERS)
  );
}

const normal = (text: string): string => text.normalize("NFC").trim().toLowerCase();
const meanings = (text: string): string[] =>
  normal(text)
    .split(/[,;/]/)
    .map((part) => part.trim())
    .filter(Boolean);

/** "большой" and "большой, крупный" are both right answers to one clue, so neither may be a trap for the other. */
export function sameMeaning(a: string, b: string): boolean {
  const known = new Set(meanings(a));
  return meanings(b).some((part) => known.has(part));
}

export type FeedWord = Omit<FeedItem, "options" | "right">;

/**
 * Traps for one word: the same word in another language the learner studies, the mix-up only a learner of several
 * languages makes, then other words of the asked language. Null when there are not enough honest ones.
 */
export function withOptions(
  word: FeedWord,
  sameWordElsewhere: readonly FeedOption[],
  others: readonly FeedWord[],
  rng: () => number,
): FeedItem | null {
  const taken = new Set([normal(word.answer)]);
  const traps: FeedOption[] = [];
  const add = (option: FeedOption): void => {
    if (traps.length >= TRAPS || taken.has(normal(option.text)) || !fitsFeed(option.text)) return;
    taken.add(normal(option.text));
    traps.push(option);
  };
  const [twin] = shuffled(
    sameWordElsewhere.filter(
      (option) => option.lang !== word.lang && !taken.has(normal(option.text)) && fitsFeed(option.text),
    ),
    rng,
  );
  if (twin) add(twin);
  for (const other of shuffled([...others], rng)) {
    if (other.lang !== word.lang || sameMeaning(other.clue, word.clue)) continue;
    add({ text: other.answer, meaning: other.clue, lang: other.lang });
  }
  if (traps.length < TRAPS) return null;
  const answer: FeedOption = { text: word.answer, meaning: word.clue, lang: word.lang };
  const options = shuffled([answer, ...traps], rng);
  return { ...word, options, right: options.indexOf(answer) };
}
