import type { LanguageCachePort } from "../../ports/language-cache.port.js";
import type { UserLanguageSettings, UserLearningLanguage } from "../../ports/user.repository.js";
import type { VocabularyRepository } from "../../ports/vocabulary.repository.js";
import type { WordReviewRepository } from "../../ports/word-review.repository.js";
import { localDayBounds } from "../momentum/momentum.math.js";
import { fitsFeed, withoutNotes } from "../word-feed/options.js";
import { fitsSnake, pickSnakeItems } from "../word-snake/pick.js";

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long a saved word is new: then its cards alone carry it. */
const FRESH_DAYS = 7;
/** A week of the fullest plan several times over, with a row for each language of a word. */
const ROWS = 200;

export interface FreshWordsDeps {
  vocabularyRepository: Pick<VocabularyRepository, "findAddedForSrs">;
  wordReviewRepository: Pick<WordReviewRepository, "findAnsweredRight">;
  languageCache: Pick<LanguageCachePort, "getAllLangs">;
}

export interface FreshWord {
  entryId: number;
  /** Answered right today, in a game or on a card. */
  learned: boolean;
}

/** The words saved in the last days that the games on the dictionary can ask, by language, the latest first. */
export async function freshWords(
  deps: FreshWordsDeps,
  userId: number,
  learner: {
    settings: Pick<UserLanguageSettings, "nativeLang" | "learningLangs"> | null;
    levels: readonly UserLearningLanguage[];
  },
  timezone: string,
  now: Date,
): Promise<(lang: string) => FreshWord[]> {
  const { start, end } = localDayBounds(timezone, now);
  const [cards, right] = await Promise.all([
    deps.vocabularyRepository.findAddedForSrs(userId, new Date(now.getTime() - FRESH_DAYS * DAY_MS), ROWS),
    deps.wordReviewRepository.findAnsweredRight(userId, start, end),
  ]);
  const learned = new Set(right);
  const codes = new Map(deps.languageCache.getAllLangs().map(({ id, code }) => [id, code]));
  const learningLangs = learner.settings?.learningLangs ?? [];
  return (language) => {
    if (cards.length === 0 || !learningLangs.includes(language)) return [];
    const picked = pickSnakeItems(
      {
        due: cards,
        ahead: [],
        nativeLang: learner.settings?.nativeLang,
        language,
        learningLangs,
        levels: learner.levels,
        languageCodeOf: (id) => codes.get(id),
        // The games take turns, so a word must suit both.
        fits: (item, level) => fitsSnake(item, level) && fitsFeed(withoutNotes(item.answer)),
      },
      ROWS,
    );
    return (picked?.items ?? []).flatMap(({ entryId }) =>
      entryId === null ? [] : [{ entryId, learned: learned.has(entryId) }],
    );
  };
}
