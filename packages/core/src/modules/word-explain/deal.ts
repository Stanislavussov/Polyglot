import { starterWords } from "../starter-words/starter-words.js";
import { withoutNotes } from "../word-feed/options.js";
import { shuffled } from "../word-snake/board.js";
import { nativeClues } from "../word-snake/clues.js";
import { pickSnakeItems } from "../word-snake/pick.js";
import { playedBefore } from "../word-snake/played.js";
import type { SnakeRequest, WordSnakeDeps } from "../word-snake/service.js";
import { EXPLAIN_OPENER } from "./opener.js";
import type { ExplainGame } from "./types.js";

/** Describing takes a minute a word, so a game stays a short one. */
export const EXPLAIN_ITEMS_PER_GAME = 5;
const CANDIDATE_ROWS = 200;
/** A missed word stays due, so without a rest it would open every game until it is guessed. */
const RESTING_WORDS = 100;
const MAX_WORDS = 3;
const MAX_LETTERS = 30;

function describable(text: string): boolean {
  const word = withoutNotes(text);
  return word.split(/\s+/).length <= MAX_WORDS && Array.from(word).length <= MAX_LETTERS;
}

/**
 * Words to describe in one studied language: the learner's own, due first, then ready-made ones of their level,
 * each group in a new order every time.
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
  const [settings, levels, due, ahead, played] = await Promise.all([
    deps.userRepository.getSettings(userId),
    deps.userRepository.getLanguageLevels(userId),
    deps.vocabularyRepository.findDueForSrs(userId, now, rows),
    deps.vocabularyRepository.findAheadForSrs(userId, now, rows),
    playedBefore(deps.wordReviewRepository, userId),
  ]);
  const codes = new Map(deps.languageCache.getAllLangs().map((l) => [l.id, l.code]));
  const nativeLang = settings?.nativeLang;
  const picked = pickSnakeItems(
    {
      due: shuffled(due, random),
      ahead: shuffled(ahead, random),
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
    EXPLAIN_ITEMS_PER_GAME,
  );
  if (!picked) return null;
  const clues = nativeLang ? nativeClues([...due, ...ahead], nativeLang, (id) => codes.get(id)) : null;
  return {
    languageCode: picked.languageCode,
    items: picked.items.map((item) => {
      const native = item.entryId === null || item.clueLang === nativeLang ? null : clues?.get(item.entryId);
      return { ...item, answer: withoutNotes(item.answer), ...(native && { clue: native, clueLang: nativeLang }) };
    }),
    opener: EXPLAIN_OPENER[picked.languageCode] ?? null,
  };
}
