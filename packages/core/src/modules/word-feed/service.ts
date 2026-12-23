import type { SrsDueVocabularyCard } from "../../ports/vocabulary.repository.js";
import { findStarterWord, starterWords } from "../starter-words/starter-words.js";
import { seededRandom, shuffled } from "../word-snake/board.js";
import { pickSnakeItems } from "../word-snake/pick.js";
import type { WordSnakeDeps } from "../word-snake/service.js";
import { type FeedWord, fitsFeed, withOptions } from "./options.js";
import { createFeedSession, type FeedOption, type FeedSession } from "./session.js";

export type WordFeedDeps = WordSnakeDeps;

export const FEED_ITEMS_PER_GAME = 15;
/** Words that only serve as traps, so a short dictionary still has some that mean something else. */
const SPARE_WORDS = 10;
const CANDIDATE_ROWS = 60;

export interface FeedRequest {
  /** Played this visit: they come after the words not played yet. */
  seen?: readonly number[];
  seenStarters?: readonly string[];
  /** Missed in an earlier game: they come first, whatever their schedule. */
  again?: readonly number[];
  againStarters?: readonly string[];
}

/** The card's text in each language the learner studies, for the entry it belongs to. */
function wordInOtherLanguages(
  cards: readonly SrsDueVocabularyCard[],
  learning: ReadonlySet<string>,
  codeOf: (id: number) => string | undefined,
): Map<number, FeedOption[]> {
  const byEntry = new Map<number, FeedOption[]>();
  for (const card of cards) {
    const sides = [
      { text: card.original, lang: codeOf(card.sourceLangId) },
      { text: card.text, lang: codeOf(card.targetLangId) },
    ];
    for (const { text, lang } of sides) {
      if (!lang || !learning.has(lang)) continue;
      byEntry.set(card.entryId, [...(byEntry.get(card.entryId) ?? []), { text, lang, meaning: "" }]);
    }
  }
  return byEntry;
}

const wordKey = (word: FeedWord): string => (word.entryId === null ? `s:${word.starterId}` : `e:${word.entryId}`);

/** Takes one word per language in turn, each word once: the same concept asked in two languages is one word played twice. */
function takeInTurn(perLanguage: readonly (readonly FeedWord[])[], count: number): FeedWord[] {
  const queues = perLanguage.map((words) => [...words]);
  const used = new Set<string>();
  const taken: FeedWord[] = [];
  while (taken.length < count && queues.some((queue) => queue.length > 0)) {
    for (const queue of queues) {
      let next = queue.shift();
      while (next && used.has(wordKey(next))) next = queue.shift();
      if (!next || taken.length >= count) continue;
      used.add(wordKey(next));
      taken.push(next);
    }
  }
  return taken;
}

/**
 * A game over every language the learner studies: their own words, due first, then ready-made words of their level
 * while the dictionary is small. Null when there is nothing to play with.
 */
export async function startWordFeed(
  deps: WordFeedDeps,
  userId: number,
  now: Date,
  { seen = [], seenStarters = [], again = [], againStarters = [] }: FeedRequest = {},
): Promise<FeedSession | null> {
  const rows = CANDIDATE_ROWS + seen.length;
  const [settings, levels, due, ahead] = await Promise.all([
    deps.userRepository.getSettings(userId),
    deps.userRepository.getLanguageLevels(userId),
    deps.vocabularyRepository.findDueForSrs(userId, now, rows),
    deps.vocabularyRepository.findAheadForSrs(userId, now, rows),
  ]);
  const codes = new Map(deps.languageCache.getAllLangs().map((l) => [l.id, l.code]));
  const codeOf = (id: number) => codes.get(id);
  const nativeLang = settings?.nativeLang;
  const learningLangs = (settings?.learningLangs ?? levels.map((l) => l.languageCode)).filter(
    (code) => code !== nativeLang,
  );
  const learning = new Set(learningLangs);

  const missed = new Set(again);
  const missedStarters = new Set(againStarters);
  const playedStarters = new Set(seenStarters);
  const cards = [...due, ...ahead];
  const dueEntries = new Set(due.map((card) => card.entryId));
  // The day and what was played already make the seed, so another game the same day lays its traps anew.
  const rng = seededRandom(`${userId}:${now.toISOString().slice(0, 10)}:${seen.length}:${seenStarters.length}`);
  const twins = wordInOtherLanguages(cards, learning, codeOf);

  const perLanguage = learningLangs.map((language): FeedWord[] => {
    const picked = pickSnakeItems(
      {
        due: [...cards.filter((card) => missed.has(card.entryId)), ...due.filter((card) => !missed.has(card.entryId))],
        ahead: ahead.filter((card) => !missed.has(card.entryId)),
        nativeLang,
        seen: seen.filter((id) => !missed.has(id)),
        language,
        learningLangs,
        levels,
        languageCodeOf: codeOf,
        fits: (item) => fitsFeed(item.answer),
        startersFor: (code, level) => {
          const words = shuffled(starterWords(level, code, nativeLang ?? ""), rng);
          const rank = (id: string) => (missedStarters.has(id) ? 0 : playedStarters.has(id) ? 2 : 1);
          return words.sort((a, b) => rank(a.id) - rank(b.id));
        },
      },
      FEED_ITEMS_PER_GAME + SPARE_WORDS,
    );
    return (picked?.items ?? []).map(({ kind: _kind, ...item }) => ({
      ...item,
      lang: language,
      due: item.entryId !== null && dueEntries.has(item.entryId),
    }));
  });

  const elsewhere = (word: FeedWord): FeedOption[] => {
    const options =
      word.entryId !== null
        ? (twins.get(word.entryId) ?? [])
        : learningLangs.flatMap((lang) => {
            const found = word.starterId ? findStarterWord(word.starterId, lang, nativeLang ?? "") : null;
            return found ? [{ text: found.text, lang, meaning: "" }] : [];
          });
    return options.map((option) => ({ ...option, meaning: word.clue }));
  };
  const pool = perLanguage.flat();
  const items = takeInTurn(perLanguage, FEED_ITEMS_PER_GAME).flatMap(
    (word) => withOptions(word, elsewhere(word), pool, rng) ?? [],
  );
  return items.length > 0 ? createFeedSession(items) : null;
}
