import { topicWordsFirst } from "../learning-topics/topic-words.js";
import { starterWords } from "../starter-words/starter-words.js";
import { fitsFeed, withoutNotes } from "../word-feed/options.js";
import { shuffled } from "../word-snake/board.js";
import { MAX_CLUE_LETTERS, nativeClues } from "../word-snake/clues.js";
import type { SnakeItem } from "../word-snake/items.js";
import { pickSnakeItems } from "../word-snake/pick.js";
import { playedBefore } from "../word-snake/played.js";
import type { SnakeRequest, WordSnakeDeps } from "../word-snake/service.js";
import { EXPLAIN_OPENER } from "./opener.js";
import type { ExplainGame } from "./types.js";

/** Describing takes a minute a word, so a game stays a short one. */
export const EXPLAIN_ITEMS_PER_GAME = 5;
const CANDIDATE_ROWS = 200;
const REMEMBERED_DESCRIBED = 1000;
/** A missed word stays due, so without a rest it would open every game until it is guessed. */
const RESTING_WORDS = 100;
/** In a game of five, none, one or two words come from outside the usual order. */
const MAX_GUESTS = 2;
/** Five games: a word described since then is too fresh to show the learner that they explain better now. */
const OLD_AFTER_WORDS = 25;
const MAX_WORDS = 3;
const MAX_LETTERS = 30;

function describable(text: string): boolean {
  const word = withoutNotes(text);
  return word.split(/\s+/).length <= MAX_WORDS && Array.from(word).length <= MAX_LETTERS;
}

/**
 * A big dictionary would never let a ready-made word in, nor an old one back while there are new ones. So now and then
 * one of each takes a place, never the first: that belongs to the learner's due word.
 */
function withGuests(ordered: readonly SnakeItem[], old: ReadonlySet<number | string>, random: () => number) {
  const game = ordered.slice(0, EXPLAIN_ITEMS_PER_GAME);
  const below = (n: number) => Math.floor(random() * n);
  const count = below(MAX_GUESTS + 1);
  const kept = game.slice(0, EXPLAIN_ITEMS_PER_GAME - count);
  const rest = ordered.slice(kept.length);
  const isOld = ({ entryId, starterId }: SnakeItem) => old.has(entryId ?? starterId ?? "");
  const oldOnes = rest.filter(isOld);
  const guests = shuffled(
    [oldOnes[below(oldOnes.length)], rest.find((item) => item.entryId === null && !isOld(item))],
    random,
  ).filter((item) => item !== undefined);
  for (const guest of guests.slice(0, count)) kept.splice(1 + below(kept.length), 0, guest);
  const fill = rest.filter((item) => !kept.includes(item));
  return [...kept, ...fill].slice(0, EXPLAIN_ITEMS_PER_GAME);
}

/**
 * Words to describe in one studied language: the learner's own, due first, then ready-made ones of their level,
 * each group in a new order every time, with a guest or two (`withGuests`).
 * Null when there is nothing to play with.
 */
export async function startWordExplain(
  deps: WordSnakeDeps,
  userId: number,
  now: Date,
  { seen = [], seenStarters = [], language }: SnakeRequest = {},
  random: () => number = Math.random,
): Promise<ExplainGame | null> {
  const rows = CANDIDATE_ROWS + seen.length;
  const [settings, levels, due, ahead, played, described] = await Promise.all([
    deps.userRepository.getSettings(userId),
    deps.userRepository.getLanguageLevels(userId),
    deps.vocabularyRepository.findDueForSrs(userId, now, rows),
    deps.vocabularyRepository.findAheadForSrs(userId, now, rows),
    playedBefore(deps.wordReviewRepository, userId),
    deps.wordReviewRepository.findPlayedWords(userId, ["explain"], REMEMBERED_DESCRIBED),
  ]);
  const codes = new Map(deps.languageCache.getAllLangs().map((l) => [l.id, l.code]));
  const nativeLang = settings?.nativeLang;
  const topicsFirst = await topicWordsFirst(deps, userId, settings, now);
  const picked = pickSnakeItems(
    {
      due: topicsFirst(shuffled(due, random)),
      ahead: topicsFirst(shuffled(ahead, random)),
      nativeLang,
      played,
      resting: RESTING_WORDS,
      seen,
      seenStarters,
      language,
      learningLangs: (settings?.learningLangs ?? levels.map((l) => l.languageCode)).filter((c) => c !== nativeLang),
      levels,
      languageCodeOf: (id) => codes.get(id),
      fits: (item) => describable(item.answer),
      startersFor: (code, level) => {
        // "Good morning" or "because" is a word to use, not one to describe.
        const words = starterWords(level, code, nativeLang ?? "").filter((w) => w.kind === "word" && w.pos !== "other");
        return shuffled(words, random);
      },
    },
    Number.POSITIVE_INFINITY,
  );
  if (!picked) return null;
  const old = new Set(
    described
      .slice(0, -OLD_AFTER_WORDS)
      .filter(({ entryId, lang }) => entryId !== null || lang === picked.languageCode)
      .flatMap(({ entryId, starterId }) => entryId ?? starterId ?? []),
  );
  const cluesUpTo = (letters: number) =>
    nativeLang ? nativeClues([...due, ...ahead], nativeLang, (id) => codes.get(id), letters) : null;
  const clues = cluesUpTo(Number.POSITIVE_INFINITY);
  const shortClues = cluesUpTo(MAX_CLUE_LETTERS);
  return {
    languageCode: picked.languageCode,
    items: withGuests(picked.items, old, random).map((item) => {
      const native = item.entryId === null || item.clueLang === nativeLang ? null : clues?.get(item.entryId);
      const answer = withoutNotes(item.answer);
      const elsewhere = fitsFeed(answer) && (item.entryId === null || shortClues?.has(item.entryId) !== false);
      return { ...item, answer, elsewhere, ...(native && { clue: native, clueLang: nativeLang }) };
    }),
    opener: EXPLAIN_OPENER[picked.languageCode] ?? null,
  };
}
