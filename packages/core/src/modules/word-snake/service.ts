import type { LanguageCachePort } from "../../ports/language-cache.port.js";
import type { UserRepository } from "../../ports/user.repository.js";
import type { VocabularyRepository } from "../../ports/vocabulary.repository.js";
import { pickSnakeItems } from "./pick.js";
import { createSnakeSession, type SnakeSession } from "./session.js";

export interface WordSnakeDeps {
  vocabularyRepository: Pick<VocabularyRepository, "findDueForSrs" | "findAheadForSrs">;
  userRepository: Pick<UserRepository, "getSettings" | "getLanguageLevels">;
  languageCache: Pick<LanguageCachePort, "getAllLangs">;
}

/** Enough rows that words filtered out by level or language still leave a full game. */
const CANDIDATE_ROWS = 60;

/**
 * Today's game from the learner's own dictionary, or null when no saved word fits yet
 * (an empty dictionary, or only sentences). Reopened the same UTC day, it deals the same boards.
 * `seen` holds the entries already played this visit; other words come before them.
 */
export async function startWordSnake(
  deps: WordSnakeDeps,
  userId: number,
  now: Date,
  seen: readonly number[] = [],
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
  const picked = pickSnakeItems({
    due,
    ahead,
    nativeLang: settings?.nativeLang,
    seen,
    learningLangs,
    levels,
    languageCodeOf: (id) => codes.get(id),
  });
  if (!picked) return null;
  return createSnakeSession({ ...picked, seed: `${userId}:${now.toISOString().slice(0, 10)}` });
}
