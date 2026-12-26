import { shuffled } from "../word-snake/board.js";
import { isPhrase } from "../word-snake/items.js";
import type { FeedItem, FeedOption } from "./session.js";
import { soundKey } from "./sounds.js";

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

export type FeedWord = Omit<FeedItem, "options" | "right">;

/** The first meaning of "большой, крупный (о размере)" that a sweet can hold; null when none is short enough. */
export function sweetMeaning(clue: string): string | null {
  const parts = withoutNotes(clue).split(/[,;/]/);
  return parts.map((part) => part.trim()).find(fitsFeed) ?? null;
}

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

/**
 * The same order by ear: the word is heard, and the sweets are what it and two other words of its language mean.
 * Null when there are not enough honest ones.
 */
export function withMeanings(
  word: FeedWord,
  nativeLang: string,
  others: readonly FeedWord[],
  rng: () => number,
  /** Synonyms the cards name, by entry. */
  synonyms: ReadonlyMap<number, readonly string[]>,
  /** Every known meaning of whatever sounds like the word: on hearing it each of them is right. */
  heardAs: readonly string[],
): FeedItem | null {
  const synonymsOf = ({ entryId }: FeedWord) => (synonyms.get(entryId ?? -1) ?? []).join(",");
  const rightToo = [word.clue, ...heardAs, synonymsOf(word)].join(",");
  const sound = soundKey(word.answer, word.lang);
  const isTrap = (other: FeedWord): boolean =>
    other.lang === word.lang &&
    soundKey(other.answer, other.lang) !== sound &&
    !sameMeaning(rightToo, other.clue) &&
    !sameMeaning(rightToo, other.answer) &&
    !sameMeaning(synonymsOf(other), word.answer);
  const turned = (from: FeedWord): FeedWord[] => {
    const answer = sweetMeaning(from.clue);
    return answer === null ? [] : [{ ...from, answer, clue: from.answer, lang: nativeLang }];
  };
  const [asked] = turned(word);
  const dealt = asked && withOptions(asked, [], others.filter(isTrap).flatMap(turned), rng);
  return dealt ? { ...word, byEar: true, options: dealt.options, right: dealt.right } : null;
}
