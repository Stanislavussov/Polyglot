import type { LanguageCachePort } from "../../ports/language-cache.port.js";
import type { UserRepository } from "../../ports/user.repository.js";
import type { VocabularyRepository } from "../../ports/vocabulary.repository.js";
import { starterWords } from "../starter-words/starter-words.js";
import { seededRandom, shuffled } from "./board.js";
import { pickSnakeItems } from "./pick.js";
import { createSnakeSession, type SnakeSession } from "./session.js";

export interface WordSnakeDeps {
  vocabularyRepository: Pick<VocabularyRepository, "findDueForSrs" | "findAheadForSrs">;
  userRepository: Pick<UserRepository, "getSettings" | "getLanguageLevels">;
  languageCache: Pick<LanguageCachePort, "getAllLangs">;
}

/** Enough rows that words filtered out by level or language still leave a full game. */
const CANDIDATE_ROWS = 60;

export interface SnakeRequest {
  /** Entries already played this visit; other words come before them. */
  seen?: readonly number[];
  /** The same for ready-made words. */
  seenStarters?: readonly string[];
  /** The studied language to play in. */
  language?: string;
}

/**
 * Today's game from the learner's own dictionary, filled up with ready-made words of their level while
 * the dictionary is small. Null when there is neither: a language with no ready-made words and nothing
 * saved in it. Reopened the same UTC day, it deals the same boards.
 */
export async function startWordSnake(
  deps: WordSnakeDeps,
  userId: number,
  now: Date,
  { seen = [], seenStarters = [], language }: SnakeRequest = {},
): Promise<SnakeSession | null> {
  const rows = CANDIDATE_ROWS + seen.length;
  const [settings, levels, due, ahead] = await Promise.all([
    deps.userRepository.getSettings(userId),
    deps.userRepository.getLanguageLevels(userId),
    deps.vocabularyRepository.findDueForSrs(userId, now, rows),
    deps.vocabularyRepository.findAheadForSrs(userId, now, rows),
  ]);
  const codes = new Map(deps.languageCache.getAllLangs().map((l) => [l.id, l.code]));
  const learningLangs = (settings?.learningLangs ?? levels.map((l) => l.languageCode)).filter(
    (code) => code !== settings?.nativeLang,
  );
  const seed = `${userId}:${now.toISOString().slice(0, 10)}`;
  const played = new Set(seenStarters);
  const picked = pickSnakeItems({
    due,
    ahead,
    nativeLang: settings?.nativeLang,
    seen,
    language,
    startersFor: (code, level) => {
      const words = shuffled(starterWords(level, code, settings?.nativeLang ?? ""), seededRandom(seed));
      return [...words.filter((w) => !played.has(w.id)), ...words.filter((w) => played.has(w.id))];
    },
    learningLangs,
    levels,
    languageCodeOf: (id) => codes.get(id),
  });
  if (!picked) return null;
  return createSnakeSession({ ...picked, seed });
}
