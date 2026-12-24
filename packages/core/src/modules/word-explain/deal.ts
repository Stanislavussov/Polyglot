import { starterWords } from "../starter-words/starter-words.js";
import { withoutNotes } from "../word-feed/options.js";
import { seededRandom, shuffled } from "../word-snake/board.js";
import { nativeClues } from "../word-snake/clues.js";
import { pickSnakeItems } from "../word-snake/pick.js";
import { playedBefore } from "../word-snake/played.js";
import type { SnakeRequest, WordSnakeDeps } from "../word-snake/service.js";
import { EXPLAIN_OPENER } from "./opener.js";
import type { ExplainGame } from "./types.js";

/** Describing takes a minute a word, so a game stays a short one. */
export const EXPLAIN_ITEMS_PER_GAME = 5;
const CANDIDATE_ROWS = 200;
const MAX_WORDS = 3;
const MAX_LETTERS = 30;

function describable(text: string): boolean {
  const word = withoutNotes(text);
  return word.split(/\s+/).length <= MAX_WORDS && Array.from(word).length <= MAX_LETTERS;
}

/**
 * Words to describe in one studied language: the learner's own, due first, then ready-made ones of their level.
 * Null when there is nothing to play with.
 */
export async function startWordExplain(
  deps: WordSnakeDeps,
  userId: number,
  now: Date,
  { seen = [], seenStarters = [], language }: SnakeRequest = {},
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
  const rng = seededRandom(`${userId}:${now.toISOString().slice(0, 10)}:explain`);
  const picked = pickSnakeItems(
    {
      due,
      ahead,
      nativeLang,
      played,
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
        return shuffled(words, rng);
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
