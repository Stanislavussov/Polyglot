import { type AnswerDetails, type RatedRow, rateEntry, recordMatureIfCrossed, type SrsRating } from "@polyglot/core";
import type { WebServices } from "../services.js";

/**
 * Same write path as a bot flashcard rating: grade, SM-2 per language row, review log, long-term-memory credit.
 * Null when the entry is not the learner's (or gone).
 */
export async function rateWord(
  services: WebServices,
  userId: number,
  entryId: number,
  rating: SrsRating,
  sessionType: string,
  answer?: Omit<AnswerDetails, "rating">,
): Promise<Map<number, RatedRow> | null> {
  const written = await rateEntry(
    { vocabulary: services.vocabularyRepository, reviews: services.wordReviewRepository },
    userId,
    entryId,
    rating,
    sessionType,
    { answer },
  );
  if (!written) return null;
  for (const [translationId, result] of written) {
    await recordMatureIfCrossed(services.momentumService, {
      userId,
      entryId,
      translationId,
      interval: result.interval,
    });
  }
  return written;
}
