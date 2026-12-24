import type { AnswerDetails, AnsweredWord, WordReviewRepository } from "@polyglot/core";
import { and, eq } from "drizzle-orm";
import { getDb } from "../connection.js";
import { wordReviewLog } from "../schema.js";

async function insert(
  userId: number,
  word: { entryId?: number; starterId?: string; lang?: string },
  sessionType: string,
  { at, ...details }: AnswerDetails,
): Promise<void> {
  await getDb()
    .insert(wordReviewLog)
    .values({ ...details, ...word, userId, sessionType, reviewedAt: at })
    .onConflictDoNothing();
}

export const wordReviewRepository: WordReviewRepository = {
  async logReview(userId: number, entryId: number, sessionType: string, details: AnswerDetails = {}): Promise<void> {
    await insert(userId, { entryId }, sessionType, details);
  },

  async logPractice(
    userId: number,
    word: AnsweredWord,
    sessionType: string,
    details: AnswerDetails = {},
  ): Promise<void> {
    await insert(userId, word, sessionType, details);
  },

  async hasAnswer(userId: number, answerId: string): Promise<boolean> {
    const rows = await getDb()
      .select({ id: wordReviewLog.id })
      .from(wordReviewLog)
      .where(and(eq(wordReviewLog.userId, userId), eq(wordReviewLog.answerId, answerId)))
      .limit(1);
    return rows.length > 0;
  },
};
