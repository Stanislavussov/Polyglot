import type { AnswerDetails, AnsweredWord, PlayedGameWord, WordReviewRepository } from "@polyglot/core";
import { and, desc, eq, gte, inArray, isNotNull, lt, max, ne, sql } from "drizzle-orm";
import { getDb } from "../connection.js";
import { vocabularyEntries, wordReviewLog } from "../schema.js";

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

  async findPlayedWords(userId: number, sessionTypes: readonly string[], limit: number): Promise<PlayedGameWord[]> {
    const { entryId, starterId, lang, reviewedAt, sessionType } = wordReviewLog;
    const latest = await getDb()
      .select({ entryId, starterId, lang })
      .from(wordReviewLog)
      .where(and(eq(wordReviewLog.userId, userId), inArray(sessionType, [...sessionTypes])))
      .groupBy(entryId, starterId, lang)
      .orderBy(desc(max(reviewedAt)))
      .limit(limit);
    return latest.reverse();
  },

  async findAnsweredRight(userId: number, from: Date, to: Date): Promise<number[]> {
    const { entryId, rating, reviewedAt } = wordReviewLog;
    const rows = await getDb()
      .selectDistinct({ entryId })
      .from(wordReviewLog)
      .where(
        and(
          eq(wordReviewLog.userId, userId),
          gte(reviewedAt, from),
          lt(reviewedAt, to),
          isNotNull(entryId),
          // Without a rating it is no grade: `ne` leaves those rows out too.
          ne(rating, "again"),
        ),
      );
    return rows.flatMap((row) => row.entryId ?? []);
  },

  async countAnswers(userId, since, limit) {
    const { entryId, rating, reviewedAt } = wordReviewLog;
    const wrong = sql<number>`(count(*) filter (where ${rating} = 'again'))::int`;
    return getDb()
      .select({
        word: vocabularyEntries.original,
        right: sql<number>`(count(*) filter (where ${rating} <> 'again'))::int`,
        wrong,
      })
      .from(wordReviewLog)
      .innerJoin(vocabularyEntries, eq(entryId, vocabularyEntries.id))
      .where(and(eq(wordReviewLog.userId, userId), gte(reviewedAt, since)))
      .groupBy(vocabularyEntries.id, vocabularyEntries.original)
      .orderBy(desc(wrong), vocabularyEntries.id)
      .limit(limit);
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
