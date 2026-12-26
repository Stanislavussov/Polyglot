import type { SrsDueVocabularyCard, VocabularyRepository } from "../../ports/vocabulary.repository.js";
import { topicWordsFirst } from "../learning-topics/topic-words.js";
import { findStarterWord, starterWords } from "../starter-words/starter-words.js";
import { seededRandom, shuffled } from "../word-snake/board.js";
import { MAX_CLUE_LETTERS, nativeClues } from "../word-snake/clues.js";
import type { SnakeItem } from "../word-snake/items.js";
import { fitsSnake, pickSnakeItems } from "../word-snake/pick.js";
import { playedBefore } from "../word-snake/played.js";
import { isWordOrPhrase, type WordSnakeDeps } from "../word-snake/service.js";
import { ALL_LANGUAGES } from "../word-snake/session.js";
import { takeInTurn } from "../word-snake/turns.js";
import { type FeedWord, fitsFeed, sweetMeaning, withMeanings, withOptions, withoutNotes } from "./options.js";
import { createFeedSession, type FeedOption, type FeedSession } from "./session.js";
import { soundKey } from "./sounds.js";

export interface WordFeedDeps extends Omit<WordSnakeDeps, "vocabularyRepository"> {
  vocabularyRepository: Pick<
    VocabularyRepository,
    "findDueForSrs" | "findAheadForSrs" | "findUnlearnt" | "findDueLearnt"
  >;
}

export const FEED_ITEMS_PER_GAME = 15;
/** Words that only serve as traps, so a short dictionary still has some that mean something else. */
const SPARE_WORDS = 10;
/** One row per word and translation language: enough for a game to draw on a dictionary of hundreds of words. */
const CANDIDATE_ROWS = 300;

export interface FeedRequest {
  /** One studied language, or `ALL_LANGUAGES`, with the same word in another of them as a trap. Anything else plays the main one. */
  language?: string;
  /** Played this visit: they come after the words not played yet. */
  seen?: readonly number[];
  seenStarters?: readonly string[];
  /** Missed in an earlier game: they come first, whatever their schedule. */
  again?: readonly number[];
  againStarters?: readonly string[];
  /** The learning of the day: saved words never recalled yet come before all others. */
  unlearnt?: boolean;
  /** The repeating of the day: the due words it counts come first, see `SnakeRequest`. */
  learnt?: boolean;
  /** The word is said and its meaning is picked. The caller asks for it only when the learner can hear words. */
  byEar?: boolean;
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
      byEntry.set(card.entryId, [
        ...(byEntry.get(card.entryId) ?? []),
        { text: withoutNotes(text), lang, meaning: "" },
      ]);
    }
  }
  return byEntry;
}

/** What else the entry's own card accepts as the word: its synonyms and other variants. */
function otherRightAnswers(cards: readonly SrsDueVocabularyCard[]): Map<number, string[]> {
  const found = new Map<number, string[]>();
  for (const { entryId, details, sourceUsage } of cards) {
    const variants = details?.alternatives ?? [];
    const synonyms = [
      ...(details?.synonyms ?? []),
      ...variants.flatMap((variant) => [variant, ...(variant.synonyms ?? [])]),
      ...(sourceUsage?.synonyms ?? []),
    ];
    found.set(entryId, [...(found.get(entryId) ?? []), ...synonyms.map(({ text }) => withoutNotes(text))]);
  }
  return found;
}

const heard = (text: string, lang: string): string => `${lang}:${soundKey(text, lang)}`;

/** A game takes one of the learner's two cards "Bank"; heard, the word means what the other card says as well. */
function meaningsBySound(
  cards: readonly SrsDueVocabularyCard[],
  clues: ReadonlyMap<number, string> | null,
  codeOf: (id: number) => string | undefined,
): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const card of cards) {
    const sides = [
      { text: card.original, lang: codeOf(card.sourceLangId) },
      { text: card.text, lang: codeOf(card.targetLangId) },
    ];
    for (const { text, lang } of sides) {
      const key = heard(withoutNotes(text), lang ?? "");
      found.set(key, [...(found.get(key) ?? []), clues?.get(card.entryId) ?? ""]);
    }
  }
  return found;
}

/**
 * A game in one language the learner studies, or in all of them: their own words, due first, then ready-made words of their level
 * while the dictionary is small. Null when there is nothing to play with.
 */
export async function startWordFeed(
  deps: WordFeedDeps,
  userId: number,
  now: Date,
  {
    seen = [],
    seenStarters = [],
    again = [],
    againStarters = [],
    unlearnt = false,
    learnt = false,
    language: asked,
    byEar,
  }: FeedRequest = {},
): Promise<FeedSession | null> {
  const rows = CANDIDATE_ROWS + seen.length;
  const [settings, levels] = await Promise.all([
    deps.userRepository.getSettings(userId),
    deps.userRepository.getLanguageLevels(userId),
  ]);
  const nativeLang = settings?.nativeLang;
  const studied = (settings?.learningLangs ?? levels.map((l) => l.languageCode)).filter((code) => code !== nativeLang);
  const single = studied.find((code) => code === asked) ?? studied[0];
  const learningLangs = asked === ALL_LANGUAGES || !single ? studied : [single];
  const wordsOf = asked === ALL_LANGUAGES ? undefined : single;
  const [due, ahead, newest, ofDay, played] = await Promise.all([
    deps.vocabularyRepository.findDueForSrs(userId, now, rows),
    deps.vocabularyRepository.findAheadForSrs(userId, now, rows),
    // Asked for by themselves: a word saved today is due tomorrow, and a large dictionary's `ahead` may not reach it.
    unlearnt ? deps.vocabularyRepository.findUnlearnt(userId, rows, wordsOf) : [],
    learnt ? deps.vocabularyRepository.findDueLearnt(userId, now, rows, wordsOf) : [],
    playedBefore(deps.wordReviewRepository, userId),
  ]);
  const codes = new Map(deps.languageCache.getAllLangs().map((l) => [l.id, l.code]));
  const codeOf = (id: number) => codes.get(id);
  const learning = new Set(learningLangs);
  const earLang = byEar ? nativeLang : undefined;

  const toLearn = new Set(newest.map((card) => card.entryId));
  const saved = [
    ...new Map([...ofDay, ...due, ...newest, ...ahead].map((card) => [card.translationId, card])).values(),
  ];
  const clues = nativeLang ? nativeClues(saved, nativeLang, codeOf, MAX_CLUE_LETTERS) : null;
  const askable = (card: SrsDueVocabularyCard) => !clues || clues.has(card.entryId);
  const cards = saved.filter(askable);
  // The last of the missed is asked for first.
  const wanted = [...again, ...cards.flatMap(({ entryId }) => (toLearn.has(entryId) ? entryId : [])).reverse()];
  const dueEntries = new Set([...ofDay, ...due].map((card) => card.entryId));
  // The day and what was played already make the seed, so another game the same day lays its traps anew.
  const rng = seededRandom(`${userId}:${now.toISOString().slice(0, 10)}:${seen.length}:${seenStarters.length}`);
  // A right answer leaves a word that is not due where it stood, so in the schedule's order the same ones would open every day.
  const topicsFirst = await topicWordsFirst(deps, userId, settings, now);
  const anyOrder = topicsFirst(shuffled(ahead, rng));
  const twins = wordInOtherLanguages(cards, learning, codeOf);

  const perLanguage = learningLangs.map((language): FeedWord[] => {
    const picked = pickSnakeItems(
      {
        due: [...ofDay, ...topicsFirst(due)].filter(askable),
        ahead: [...newest, ...anyOrder].filter(askable),
        nativeLang,
        played,
        seen,
        seenStarters,
        again: wanted,
        againStarters,
        language,
        learningLangs,
        levels,
        languageCodeOf: codeOf,
        fits: ({ entryId, answer, clue }) =>
          earLang
            ? Array.from(answer).length <= MAX_CLUE_LETTERS && sweetMeaning(clues?.get(entryId ?? -1) ?? clue) !== null
            : fitsFeed(withoutNotes(answer)),
        startersFor: (code, level) => shuffled(starterWords(level, code, nativeLang ?? ""), rng),
      },
      FEED_ITEMS_PER_GAME + SPARE_WORDS,
    );
    const inSnake = (item: SnakeItem): boolean => {
      const starter = item.starterId ? findStarterWord(item.starterId, language, nativeLang ?? "") : null;
      return fitsSnake(item, picked?.level ?? "") && (!starter || isWordOrPhrase(starter));
    };
    return (picked?.items ?? []).map(({ kind, ...item }) => ({
      ...item,
      elsewhere: inSnake({ ...item, kind }),
      ...(item.entryId !== null && clues?.has(item.entryId)
        ? { clue: clues.get(item.entryId) ?? item.clue, clueLang: nativeLang }
        : {}),
      answer: withoutNotes(item.answer),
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
  const alsoRight = otherRightAnswers(cards);
  const heardAs = meaningsBySound(earLang ? cards : [], clues, codeOf);
  const items = takeInTurn(perLanguage, FEED_ITEMS_PER_GAME).flatMap(
    (word) =>
      (earLang
        ? withMeanings(word, earLang, pool, rng, alsoRight, heardAs.get(heard(word.answer, word.lang)) ?? [])
        : withOptions(word, elsewhere(word), pool, rng, alsoRight.get(word.entryId ?? -1))) ?? [],
  );
  return items.length > 0 ? createFeedSession(items) : null;
}
