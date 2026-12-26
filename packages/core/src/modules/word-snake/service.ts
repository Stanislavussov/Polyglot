import type { LanguageCachePort } from "../../ports/language-cache.port.js";
import type { UserRepository } from "../../ports/user.repository.js";
import type { VocabularyRepository } from "../../ports/vocabulary.repository.js";
import type { WordReviewRepository } from "../../ports/word-review.repository.js";
import { type TopicWordsDeps, topicWordsFirst } from "../learning-topics/topic-words.js";
import { type StarterWord, starterWords } from "../starter-words/starter-words.js";
import { seededRandom, shuffled } from "./board.js";
import { pickSnakeItems, SNAKE_ITEMS_PER_GAME, type SnakeCandidates } from "./pick.js";
import { playedBefore } from "./played.js";
import { ALL_LANGUAGES, createSnakeSession, type SnakeSession } from "./session.js";
import { takeInTurn } from "./turns.js";
import { easeIn } from "./warm-up.js";

export interface WordSnakeDeps extends TopicWordsDeps {
  vocabularyRepository: Pick<VocabularyRepository, "findDueForSrs" | "findAheadForSrs">;
  userRepository: Pick<UserRepository, "getSettings" | "getLanguageLevels">;
  languageCache: Pick<LanguageCachePort, "getAllLangs">;
  wordReviewRepository: Pick<WordReviewRepository, "findPlayedWords">;
}

/**
 * Enough rows that a learner's own words fill the game even when sentences, long phrases and other languages,
 * which it leaves out, come first in the schedule.
 */
const CANDIDATE_ROWS = 200;

/** The ready-made set keeps sentences too: "how are you" as a phrase of no part of speech, "I don't know" as a verb. */
const isWordOrPhrase = (word: StarterWord): boolean =>
  word.kind === "word" || (word.pos !== "other" && !word.id.startsWith("I "));

export interface SnakeRequest {
  /** Entries already played this visit; other words come before them. */
  seen?: readonly number[];
  /** The same for ready-made words. */
  seenStarters?: readonly string[];
  /** Asked for by the plan of the day: they come first, whatever their schedule. */
  again?: readonly number[];
  /** One studied language, or `ALL_LANGUAGES`. Without it, the one with the most words. */
  language?: string;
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
  { seen = [], seenStarters = [], again = [], language }: SnakeRequest = {},
): Promise<SnakeSession | null> {
  const rows = CANDIDATE_ROWS + seen.length;
  const [settings, levels, due, ahead, played] = await Promise.all([
    deps.userRepository.getSettings(userId),
    deps.userRepository.getLanguageLevels(userId),
    deps.vocabularyRepository.findDueForSrs(userId, now, rows),
    deps.vocabularyRepository.findAheadForSrs(userId, now, rows),
    playedBefore(deps.wordReviewRepository, userId),
  ]);
  const codes = new Map(deps.languageCache.getAllLangs().map((l) => [l.id, l.code]));
  const learningLangs = (settings?.learningLangs ?? levels.map((l) => l.languageCode)).filter(
    (code) => code !== settings?.nativeLang,
  );
  const seed = `${userId}:${now.toISOString().slice(0, 10)}`;
  const topicsFirst = await topicWordsFirst(deps, userId, settings, now);
  const asked = new Set(again);
  const candidates: SnakeCandidates = {
    due: [
      ...[...due, ...ahead].filter(({ entryId }) => asked.has(entryId)),
      ...topicsFirst(due).filter(({ entryId }) => !asked.has(entryId)),
    ],
    ahead: topicsFirst(ahead).filter(({ entryId }) => !asked.has(entryId)),
    nativeLang: settings?.nativeLang,
    played,
    seen: seen.filter((id) => !asked.has(id)),
    seenStarters,
    startersFor: (code, level) =>
      shuffled(starterWords(level, code, settings?.nativeLang ?? "").filter(isWordOrPhrase), seededRandom(seed)),
    learningLangs,
    levels,
    languageCodeOf: (id) => codes.get(id),
  };
  if (language === ALL_LANGUAGES && learningLangs.length > 1) {
    const picks = learningLangs.flatMap((code) => pickSnakeItems({ ...candidates, language: code }) ?? []);
    const items = takeInTurn(
      picks.map((pick) => pick.items.map((item) => ({ ...item, lang: pick.languageCode, level: pick.level }))),
      SNAKE_ITEMS_PER_GAME,
    );
    const [main] = picks;
    return main
      ? createSnakeSession({ items: easeIn(items), seed, languageCode: ALL_LANGUAGES, level: main.level })
      : null;
  }
  const picked = pickSnakeItems({ ...candidates, language });
  if (!picked) return null;
  return createSnakeSession({ ...picked, items: easeIn(picked.items), seed });
}
