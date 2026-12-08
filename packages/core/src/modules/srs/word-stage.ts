/**
 * The learner-facing ladder a saved word climbs: new → learning → known → in long-term
 * memory. Read from the SM-2 state, so it needs no stored column. `mature` was the only
 * stage the Progress screen showed, and it takes ~22 days to reach — a learner could study
 * for weeks and see nothing move (@docs/tasks/progress-word-stages.md).
 */
import type { EntrySrsLevel } from "../../ports/vocabulary.repository.js";
import type { SrsRating } from "./types.js";

export const WORD_STAGES = ["new", "learning", "known", "mature"] as const;

export type WordStage = (typeof WORD_STAGES)[number];

export type WordStageCounts = Record<WordStage, number>;

/**
 * `srsInterval` at which a word counts as "stuck" (momentum §3.10). Pinned to the SM-2
 * ladder in `sm2.ts`: four consecutive "good" gives 1, 6, 15, 38, so the threshold is
 * crossed on the fourth review — 22 calendar days after the first.
 */
export const MATURE_INTERVAL_DAYS = 21;

/** SM-2 hands out 6 days on the second recall in a row: a word remembered on two separate days. */
export const KNOWN_INTERVAL_DAYS = 6;

interface StageInput {
  interval: number;
  reviewCount: number;
}

export function wordStage({ interval, reviewCount }: StageInput): WordStage {
  if (reviewCount === 0) return "new";
  if (interval >= MATURE_INTERVAL_DAYS) return "mature";
  if (interval >= KNOWN_INTERVAL_DAYS) return "known";
  return "learning";
}

const rank = (stage: WordStage): number => WORD_STAGES.indexOf(stage);

/**
 * The stage one rating lifted an entry to, or null. Only a recall counts: "again" on a new
 * word does start its schedule, but telling the learner a word they just forgot moved up
 * would be the hollow praise this ladder exists to replace.
 */
export function entryStageUp(
  rating: SrsRating,
  rows: Iterable<StageInput & { previous: StageInput }>,
): WordStage | null {
  if (rating !== "good" && rating !== "easy") return null;
  let best: WordStage | null = null;
  for (const row of rows) {
    const after = wordStage(row);
    if (rank(after) <= rank(wordStage(row.previous))) continue;
    if (best === null || rank(after) > rank(best)) best = after;
  }
  return best;
}

export function wordStageCounts(levels: ReadonlyArray<EntrySrsLevel>): WordStageCounts {
  const counts: WordStageCounts = { new: 0, learning: 0, known: 0, mature: 0 };
  for (const level of levels) {
    counts[wordStage({ interval: level.interval, reviewCount: level.reviewed ? 1 : 0 })] += level.entries;
  }
  return counts;
}
