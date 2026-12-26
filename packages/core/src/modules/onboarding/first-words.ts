import type { UserLearningLanguage } from "../../ports/user.repository.js";
import { starterWords } from "../starter-words/starter-words.js";
import { type FeedWord, fitsFeed, lookAlike, withOptions } from "../word-feed/options.js";
import { createFeedSession, type FeedItem, type FeedSession } from "../word-feed/session.js";
import { seededRandom, shuffled } from "../word-snake/board.js";
import { isPhrase, snakeItemKind } from "../word-snake/items.js";
import { fitsSnake } from "../word-snake/pick.js";
import { ALL_LANGUAGES, createSnakeSession, type SnakeSession } from "../word-snake/session.js";
import { takeInTurn } from "../word-snake/turns.js";

/** Few enough to be over in a minute, and enough to feel a word come back. */
export const FIRST_WORDS = 3;
export const FIRST_WORDS_SPELLED = 2;
/** An article is not counted: "das Haus" spells four letters. */
const MAX_LETTERS = 7;
const DEFAULT_LEVEL = "B1";

/** Two short games over the same words: first recognised among three, then spelled by heart. */
export interface FirstWords {
  feed: FeedSession;
  snake: SnakeSession;
}

export interface FirstWordsRequest {
  nativeLang: string;
  /** The main one first. */
  learningLangs: readonly string[];
  levels: readonly UserLearningLanguage[];
  /** The same seed deals the same words, so a reload does not start over with others. */
  seed: string;
}

const longestPart = (text: string): number => Math.max(...text.split(/\s+/).map((part) => Array.from(part).length));

/**
 * What a newcomer plays inside onboarding: ready-made words of their level, with no AI to wait for. Null when none of
 * their languages has any.
 */
export function dealFirstWords({ nativeLang, learningLangs, levels, seed }: FirstWordsRequest): FirstWords | null {
  const rng = seededRandom(seed);
  const levelOf = (lang: string): string =>
    levels.find(({ languageCode }) => languageCode === lang)?.proficiencyLevel ?? DEFAULT_LEVEL;

  const perLanguage = learningLangs.map((lang): FeedItem[] => {
    const words = shuffled(starterWords(levelOf(lang), lang, nativeLang), rng)
      .filter(({ kind, text }) => kind === "word" && !isPhrase(text))
      .map(
        ({ id, text, translation }): FeedWord => ({
          entryId: null,
          starterId: id,
          answer: text,
          clue: translation,
          clueLang: nativeLang,
          lang,
          due: false,
        }),
      )
      .filter(({ answer }) => fitsFeed(answer));
    const easy = words.filter(
      ({ answer, clue }) =>
        longestPart(answer) <= MAX_LETTERS &&
        !lookAlike(answer, clue) &&
        fitsSnake({ entryId: null, answer, clue, kind: snakeItemKind(answer, lang) }, levelOf(lang)),
    );
    const picked: FeedItem[] = [];
    for (const word of easy) {
      if (picked.length === FIRST_WORDS) break;
      const item = withOptions(word, [], words, rng);
      if (item) picked.push(item);
    }
    return picked;
  });
  const items = takeInTurn(perLanguage, FIRST_WORDS);
  const main = items[0]?.lang;
  if (!main) return null;

  const spelled = [...items]
    .sort((a, b) => longestPart(a.answer) - longestPart(b.answer))
    .slice(0, FIRST_WORDS_SPELLED)
    .map(({ entryId, starterId, answer, clue, clueLang, lang }) => ({
      entryId,
      starterId,
      answer,
      clue,
      clueLang,
      kind: snakeItemKind(answer, lang),
      lang,
      level: levelOf(lang),
      due: false,
    }));
  return {
    // Every word is fed: a level of the game itself is passed with a few to spare.
    feed: { ...createFeedSession(items), goal: items.length },
    snake: createSnakeSession({
      items: spelled,
      seed,
      languageCode: items.every(({ lang }) => lang === main) ? main : ALL_LANGUAGES,
      level: levelOf(main),
    }),
  };
}
