import type { LearningMistake, LearningMistakeRepository } from "@polyglot/core";
import { and, asc, count, desc, eq, gte, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { getDb } from "../connection.js";
import { learningMistakes } from "../schema.js";

type Row = typeof learningMistakes.$inferSelect;

function toMistake(row: Row): LearningMistake {
  return {
    id: row.id,
    userId: row.userId,
    source: row.source,
    sessionId: row.sessionId,
    turnId: row.turnId,
    lang: row.lang,
    context: row.context,
    fragment: row.fragment,
    correction: row.correction,
    category: row.category,
    explanation: row.explanation,
    example: row.example,
    easeFactor: row.srsEaseFactor,
    interval: row.srsInterval,
    reviewCount: row.srsReviewCount,
    streak: row.srsStreak,
    dueDate: row.srsDueDate,
    resolvedAt: row.resolvedAt,
    createdAt: row.createdAt,
  };
}

function open(userId: number) {
  return and(eq(learningMistakes.userId, userId), isNull(learningMistakes.resolvedAt));
}

export const learningMistakeRepository: LearningMistakeRepository = {
  async addMany(mistakes) {
    if (mistakes.length === 0) return [];
    const rows = await getDb().insert(learningMistakes).values(mistakes).returning();
    return rows.map(toMistake);
  },

  async deleteForTurn(turnId) {
    await getDb().delete(learningMistakes).where(eq(learningMistakes.turnId, turnId));
  },

  async listForSession(sessionId, userId) {
    const rows = await getDb()
      .select()
      .from(learningMistakes)
      .where(and(eq(learningMistakes.sessionId, sessionId), eq(learningMistakes.userId, userId)))
      .orderBy(asc(learningMistakes.id));
    return rows.map(toMistake);
  },

  async get(id, userId) {
    const rows = await getDb()
      .select()
      .from(learningMistakes)
      .where(and(eq(learningMistakes.id, id), eq(learningMistakes.userId, userId)))
      .limit(1);
    return rows[0] ? toMistake(rows[0]) : null;
  },

  async listDue(userId, now, limit) {
    const rows = await getDb()
      .select()
      .from(learningMistakes)
      .where(and(open(userId), lte(learningMistakes.srsDueDate, now)))
      .orderBy(asc(learningMistakes.srsDueDate), asc(learningMistakes.id))
      .limit(limit);
    return rows.map(toMistake);
  },

  async countDue(userId, now) {
    const [row] = await getDb()
      .select({ n: count() })
      .from(learningMistakes)
      .where(and(open(userId), lte(learningMistakes.srsDueDate, now)));
    return row?.n ?? 0;
  },

  async saveReview(id, state, resolvedAt) {
    await getDb()
      .update(learningMistakes)
      .set({
        srsEaseFactor: state.easeFactor,
        srsInterval: state.interval,
        srsReviewCount: state.reviewCount,
        srsStreak: state.streak,
        srsDueDate: state.dueDate,
        resolvedAt,
      })
      .where(eq(learningMistakes.id, id));
  },

  async list(userId, input) {
    const conditions = [
      eq(learningMistakes.userId, userId),
      input.resolved ? isNotNull(learningMistakes.resolvedAt) : isNull(learningMistakes.resolvedAt),
    ];
    if (input.source) conditions.push(eq(learningMistakes.source, input.source));
    const rows = await getDb()
      .select()
      .from(learningMistakes)
      .where(and(...conditions))
      .orderBy(desc(learningMistakes.createdAt), desc(learningMistakes.id))
      .limit(input.limit)
      .offset(input.offset);
    return rows.map(toMistake);
  },

  async categoryCounts(userId, since) {
    const n = count();
    const rows = await getDb()
      .select({ category: learningMistakes.category, count: n })
      .from(learningMistakes)
      .where(and(eq(learningMistakes.userId, userId), gte(learningMistakes.createdAt, since)))
      .groupBy(learningMistakes.category)
      .orderBy(desc(n), asc(learningMistakes.category));
    return rows;
  },

  async totals(userId) {
    const [row] = await getDb()
      .select({
        open: sql<number>`(count(*) filter (where ${learningMistakes.resolvedAt} is null))::int`,
        resolved: sql<number>`(count(*) filter (where ${learningMistakes.resolvedAt} is not null))::int`,
      })
      .from(learningMistakes)
      .where(eq(learningMistakes.userId, userId));
    return { open: row?.open ?? 0, resolved: row?.resolved ?? 0 };
  },
};
