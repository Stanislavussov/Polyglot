import { shuffled } from "../word-snake/board.js";
import type { FeedItem, FeedOption } from "./session.js";

/** The right word and two traps: three fit side by side on a phone. */
const TRAPS = 2;

const MAX_WORDS = 4;
const MAX_LETTERS = 24;
/** A longer single word does not fit a third of a 390px screen at the smallest allowed type size. */
const MAX_WORD_LETTERS = 11;

/** A saved word may carry a note, "schovat (dokonavý vid)": it does not fit a sweet and tells nothing apart. */
export function withoutNotes(text: string): string {
  return text.replace(/\s*\([^)]*\)/g, "").trim() || text.trim();
}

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
  normal(withoutNotes(text))
    .split(/[,;/]/)
    .map((part) => part.trim())
    .filter(Boolean);

/** "большой" and "большой, крупный" are both right answers to one clue, so neither may be a trap for the other. */
export function sameMeaning(a: string, b: string): boolean {
  const known = new Set(meanings(a));
  return meanings(b).some((part) => known.has(part));
}

const bare = (text: string): Set<string> =>
  new Set(
    normal(text)
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .split(/[\s'’-]+/)
      .filter(Boolean),
  );

/** "schovat" and "schovat se", "der Tisch" and "Tisch", "melón" and "melon": telling them apart is luck, not knowledge. */
export function lookAlike(a: string, b: string): boolean {
  const [short, long] = [bare(a), bare(b)].sort((x, y) => x.size - y.size) as [Set<string>, Set<string>];
  return short.size > 0 && [...short].every((word) => long.has(word));
}

/** "the table" and "to throw" are one word each to a learner. */
export const LEADS: ReadonlySet<string> = new Set(
  "to a an the der die das ein eine le la les un une el los las una il lo gli i o os as um uma".split(" "),
);
const isPhrase = (text: string): boolean => {
  const words = normal(text).split(/\s+/);
  return words.length > (LEADS.has(words[0] ?? "") ? 2 : 1);
};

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
  /** Other right answers the learner's own card names, as its synonyms. */
  alsoRight: readonly string[] = [],
): FeedItem | null {
  // A sweet that reads exactly like the order looks right whatever its language, so it is no honest trap.
  const taken = new Set([normal(word.answer), normal(word.clue), ...meanings(word.clue), ...alsoRight.map(normal)]);
  const traps: FeedOption[] = [];
  const honest = ({ text }: FeedOption): boolean =>
    fitsFeed(text) && !taken.has(normal(text)) && !lookAlike(text, word.answer) && !lookAlike(text, word.clue);
  const add = (option: FeedOption): void => {
    if (traps.length >= TRAPS || !honest(option)) return;
    taken.add(normal(option.text));
    traps.push(option);
  };
  const [twin] = shuffled(
    sameWordElsewhere.filter((option) => option.lang !== word.lang && honest(option)),
    rng,
  );
  if (twin) add(twin);
  // One phrase among single words gives itself away, so sweets of the same kind go first.
  const phrase = isPhrase(word.answer);
  const mixed = shuffled([...others], rng);
  const alike = mixed.filter((other) => isPhrase(other.answer) === phrase);
  for (const other of [...alike, ...mixed.filter((other) => !alike.includes(other))]) {
    if (other.lang !== word.lang || sameMeaning(other.clue, word.clue)) continue;
    add({ text: other.answer, meaning: other.clue, lang: other.lang });
  }
  if (traps.length < TRAPS) return null;
  const answer: FeedOption = { text: word.answer, meaning: word.clue, lang: word.lang };
  const options = shuffled([answer, ...traps], rng);
  return { ...word, options, right: options.indexOf(answer) };
}
