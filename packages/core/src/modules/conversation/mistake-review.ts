import type { MistakeSrsState } from "../../ports/learning-mistake.repository.js";
import { applySm2Review } from "../srs/sm2.js";

/** Fixed three times in a row: the habit is gone, the card stops coming back. */
export const RESOLVE_STREAK = 3;

export function answerMistake(
  state: MistakeSrsState,
  knew: boolean,
  now: Date,
): { state: MistakeSrsState; resolvedAt: Date | null } {
  const next = applySm2Review(state, knew ? "good" : "again", now);
  const streak = knew ? state.streak + 1 : 0;
  return {
    state: {
      easeFactor: next.easeFactor,
      interval: next.interval,
      reviewCount: next.reviewCount,
      streak,
      dueDate: next.dueDate,
    },
    resolvedAt: streak >= RESOLVE_STREAK ? now : null,
  };
}
