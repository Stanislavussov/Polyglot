import type { LanguageCachePort } from "../../ports/language-cache.port.js";
import type { UserRepository } from "../../ports/user.repository.js";
import type { VocabularyRepository } from "../../ports/vocabulary.repository.js";
import type { WordReviewRepository } from "../../ports/word-review.repository.js";
import { type TopicWordsDeps, topicWordsFirst } from "../learning-topics/topic-words.js";
import { type StarterWord, starterWords } from "../starter-words/starter-words.js";
import { seededRandom, shuffled } from "./board.js";
import type { SnakeItem } from "./items.js";
import { pickSnakeItems, SNAKE_ITEMS_PER_GAME, type SnakeCandidates } from "./pick.js";
import { playedBefore } from "./played.js";
import { ALL_LANGUAGES, createSnakeSession, type SnakeSession } from "./session.js";
import { takeInTurn } from "./turns.js";
import { easeIn } from "./warm-up.js";

export interface WordSnakeDeps extends TopicWordsDeps {
  vocabularyRepository: Pick<VocabularyRepository, "findDueForSrs" | "findAheadForSrs" | "findDueLearnt">;
  userRepository: Pick<UserRepository, "getSettings" | "getLanguageLevels">;
  languageCache: Pick<LanguageCachePort, "getAllLangs">;
  wordReviewRepository: Pick<WordReviewRepository, "findPlayedWords">;
}

/**
 * Enough rows that a learner's own words fill the game even when sentences, long phrases and other languages,
 * which it leaves out, come first in the schedule.
 */
const CANDIDATE_ROWS = 200;
/** "Feed the monster" looks this far at most (its rows and the words seen that day), so a word missed there is found here too. */
const ROWS_WITH_MISSED = 500;

/** The ready-made set keeps sentences too: "how are you" as a phrase of no part of speech, "I don't know" as a verb. */
export const isWordOrPhrase = (word: StarterWord): boolean =>
  word.kind === "word" || (word.pos !== "other" && !word.id.startsWith("I "));

export interface SnakeRequest {
  /** Entries already played this visit; other words come before them. */
  seen?: readonly number[];
  /** The same for ready-made words. */
  seenStarters?: readonly string[];
  /** Missed in another word game: they come first, whatever their schedule. */
  again?: readonly number[];
  againStarters?: readonly string[];
  /** One studied language, or `ALL_LANGUAGES`. Without it, the one with the most words. */
  language?: string;
  /** The repeating of the day: due words of this language recalled before come first, since the day counts no others. */
  learnt?: boolean;
}

/**
 * Today's game from the learner's own dictionary, in one language or, when asked, in all they study, filled up with ready-made words of their level while
 * the dictionary is small. Null when there is neither: a language with no ready-made words and nothing
 * saved in it. Reopened the same UTC day, it deals the same boards.
 */
export async function startWordSnake(
  deps: WordSnakeDeps,
  userId: number,
  now: Date,
  { seen = [], seenStarters = [], again = [], againStarters = [], language, learnt = false }: SnakeRequest = {},
): Promise<SnakeSession | null> {
  const missed = new Set<number | string>([...again, ...againStarters]);
  const rows = (missed.size > 0 ? ROWS_WITH_MISSED : CANDIDATE_ROWS) + seen.length;
  const [settings, levels, due, ahead, ofDay, played] = await Promise.all([
    deps.userRepository.getSettings(userId),
    deps.userRepository.getLanguageLevels(userId),
    deps.vocabularyRepository.findDueForSrs(userId, now, rows),
    deps.vocabularyRepository.findAheadForSrs(userId, now, rows),
    learnt
      ? deps.vocabularyRepository.findDueLearnt(userId, now, rows, language === ALL_LANGUAGES ? undefined : language)
      : [],
    playedBefore(deps.wordReviewRepository, userId),
  ]);
  const codes = new Map(deps.languageCache.getAllLangs().map((l) => [l.id, l.code]));
  const learningLangs = (settings?.learningLangs ?? levels.map((l) => l.languageCode)).filter(
    (code) => code !== settings?.nativeLang,
  );
  const seed = `${userId}:${now.toISOString().slice(0, 10)}`;
  const dueEntries = new Set([...ofDay, ...due].map((card) => card.entryId));
  const dealt = (items: readonly SnakeItem[]): SnakeItem[] =>
    easeIn(items).map((item) => ({ ...item, due: item.entryId !== null && dueEntries.has(item.entryId) }));
  const topicsFirst = await topicWordsFirst(deps, userId, settings, now);
  const candidates: SnakeCandidates = {
    due: [...ofDay, ...topicsFirst(due)],
    ahead: topicsFirst(ahead),
    nativeLang: settings?.nativeLang,
    played,
    seen,
    seenStarters,
    again,
    againStarters,
    startersFor: (code, level) =>
      shuffled(starterWords(level, code, settings?.nativeLang ?? "").filter(isWordOrPhrase), seededRandom(seed)),
    learningLangs,
    levels,
    languageCodeOf: (id) => codes.get(id),
  };
  if (language === ALL_LANGUAGES && learningLangs.length > 1) {
    const picks = learningLangs.flatMap((code) => pickSnakeItems({ ...candidates, language: code }) ?? []);
    const inTurn = (wanted: boolean, count: number): SnakeItem[] =>
      takeInTurn(
        picks.map(({ items, languageCode, level }) =>
          items
            .filter(({ entryId, starterId }) => missed.has(entryId ?? starterId ?? "") === wanted)
            .map((item) => ({ ...item, lang: languageCode, level })),
        ),
        count,
      );
    // Missed words of one language would not all fit into its turns.
    const returning = inTurn(true, SNAKE_ITEMS_PER_GAME);
    const items = [...returning, ...inTurn(false, SNAKE_ITEMS_PER_GAME - returning.length)];
    const [main] = picks;
    return main
      ? createSnakeSession({ items: dealt(items), seed, languageCode: ALL_LANGUAGES, level: main.level })
      : null;
  }
  const picked = pickSnakeItems({ ...candidates, language });
  if (!picked) return null;
  return createSnakeSession({ ...picked, items: dealt(picked.items), seed });
}
