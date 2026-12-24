import type { EntrySrsRow, VocabDifficulty, VocabularyRepository } from "../../ports/vocabulary.repository.js";
import type { AnswerDetails, WordReviewRepository } from "../../ports/word-review.repository.js";
import { scheduleCardRating } from "./cards-deck.js";
import type { SrsRating, SrsReviewResult } from "./types.js";

/** What a rating wrote, plus the state it replaced — the before/after a stage-up is read from. */
export interface RatedRow extends SrsReviewResult {
  previous: { interval: number; reviewCount: number };
}

/** The notification grade each rating writes, so a word keeps one grade across notifications and Cards. */
export const DIFFICULTY_BY_RATING: Record<SrsRating, VocabDifficulty> = {
  again: "hard",
  hard: "hard",
  good: "normal",
  easy: "easy",
};

export interface RateEntryPorts {
  vocabulary: Pick<VocabularyRepository, "setDifficulty" | "findEntrySrsRows" | "updateSrsState">;
  reviews: Pick<WordReviewRepository, "logReview">;
}

/**
 * A saved word is first due tomorrow, but a never-rated row has no earned gap to be ahead
 * of: treating its same-day recall as practice ahead wrote nothing, so a learner could
 * study a new word and see it stay "new" (@docs/tasks/progress-word-stages.md).
 */
function isAhead(row: { srsDueDate: Date | null; srsReviewCount: number }, now: Date): boolean {
  return row.srsReviewCount > 0 && row.srsDueDate !== null && row.srsDueDate.getTime() > now.getTime();
}

/**
 * Reschedules every live language row of one owned entry. The deck shows every
 * language, so one rating covers all of them; each row is scheduled from its *own*
 * SM-2 state — copying the rated row's numbers across would reset schedules the
 * reader earned in another language — and a row still ahead of its due date is
 * practice ahead. Returns the state written per translation id; rows SM-2 declined
 * to touch are absent.
 */
export async function rescheduleEntry(
  vocabulary: RateEntryPorts["vocabulary"],
  userId: number,
  entryId: number,
  rating: SrsRating,
  options: { retry?: boolean } = {},
  now: Date = new Date(),
): Promise<Map<number, RatedRow>> {
  const rows = await vocabulary.findEntrySrsRows(userId, entryId);
  return writeSchedules(vocabulary, plannedSchedules(rows, rating, options, now));
}

function plannedSchedules(
  rows: readonly EntrySrsRow[],
  rating: SrsRating,
  options: { retry?: boolean },
  now: Date,
): Map<number, RatedRow> {
  const planned = new Map<number, RatedRow>();
  for (const row of rows) {
    const next = scheduleCardRating(
      // `dueDate` is unused by SM-2; `ahead` carries everything it says.
      { easeFactor: row.srsEaseFactor, interval: row.srsInterval, reviewCount: row.srsReviewCount, dueDate: null },
      rating,
      { ahead: isAhead(row, now), retry: options.retry },
      now,
    );
    if (next) {
      planned.set(row.translationId, {
        ...next,
        previous: { interval: row.srsInterval, reviewCount: row.srsReviewCount },
      });
    }
  }
  return planned;
}

async function writeSchedules(
  vocabulary: RateEntryPorts["vocabulary"],
  planned: Map<number, RatedRow>,
): Promise<Map<number, RatedRow>> {
  for (const [translationId, next] of planned) await vocabulary.updateSrsState(translationId, next);
  return planned;
}

/**
 * A first rating of an entry, as every channel records it: the notification grade,
 * the schedule and the review log. Null when the entry is not the user's (or gone).
 *
 * A rating that moves no row (practice ahead rated good/easy) keeps the grade too:
 * it is no evidence about the word, and it used to clear a "more often" star.
 */
export async function rateEntry(
  ports: RateEntryPorts,
  userId: number,
  entryId: number,
  rating: SrsRating,
  sessionType: string,
  options: { retry?: boolean; answer?: Omit<AnswerDetails, "rating"> } = {},
  now: Date = new Date(),
): Promise<Map<number, RatedRow> | null> {
  const rows = await ports.vocabulary.findEntrySrsRows(userId, entryId);
  const planned = plannedSchedules(rows, rating, options, now);
  // The rows are the user's own, so a non-empty list already proves ownership.
  const practiceOnly = rows.length > 0 && planned.size === 0 && !options.retry;
  if (!practiceOnly) {
    const saved = await ports.vocabulary.setDifficulty(entryId, userId, DIFFICULTY_BY_RATING[rating]);
    if (!saved) return null;
  }
  const written = await writeSchedules(ports.vocabulary, planned);
  await ports.reviews.logReview(userId, entryId, sessionType, { ...options.answer, rating });
  return written;
}
