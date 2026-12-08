import type { LearningMistakeRepository, MistakeSrsState } from "../../ports/learning-mistake.repository.js";
import { GRAMMAR_CATEGORY_KEYS } from "../grammar-check/grammar-check.labels.js";
import { t } from "../i18n/i18n.js";
import type { SupportedLang } from "../i18n/types.js";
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

/**
 * One answer on a "fix the phrase" card, from any channel. Null when the mistake is not this
 * learner's; an already fixed mistake answers as fixed and is not rescheduled — a second tap on
 * an old card must not undo it.
 */
export async function recordMistakeAnswer(
  repo: Pick<LearningMistakeRepository, "get" | "saveReview">,
  input: { userId: number; mistakeId: number; knew: boolean; now: Date },
): Promise<{ resolved: boolean; streak: number } | null> {
  const mistake = await repo.get(input.mistakeId, input.userId);
  if (!mistake) return null;
  if (mistake.resolvedAt) return { resolved: true, streak: mistake.streak };
  const next = answerMistake(mistake, input.knew, input.now);
  await repo.saveReview(mistake.id, next.state, next.resolvedAt);
  return { resolved: next.resolvedAt !== null, streak: next.state.streak };
}

/** Spoken and written mistakes share the grammar check's categories; an unknown one reads as "other". */
export function mistakeCategoryLabel(category: string, lang: SupportedLang): string {
  const key = GRAMMAR_CATEGORY_KEYS[category as keyof typeof GRAMMAR_CATEGORY_KEYS] ?? GRAMMAR_CATEGORY_KEYS.other;
  return t(key, lang);
}
