import type { LearningPathRepository } from "@polyglot/core";
import { eq, isNull, lte, or } from "drizzle-orm";
import { getDb } from "../connection.js";
import { learningPaths } from "../schema.js";

export const learningPathRepository: LearningPathRepository = {
  async list(userId) {
    const { lang, minutes, steps, practicedOn, startedOn, advisedAt, advice, note } = learningPaths;
    return getDb()
      .select({ lang, minutes, steps, practicedOn, startedOn, advisedAt, advice, note })
      .from(learningPaths)
      .where(eq(learningPaths.userId, userId));
  },

  async claimAdvice(userId, lang, now, last) {
    const { advisedAt } = learningPaths;
    const claimed = await getDb()
      .insert(learningPaths)
      .values({ userId, lang, advisedAt: now })
      .onConflictDoUpdate({
        target: [learningPaths.userId, learningPaths.lang],
        set: { advisedAt: now },
        setWhere: or(isNull(advisedAt), lte(advisedAt, last)),
      })
      .returning({ lang: learningPaths.lang });
    return claimed.length > 0;
  },

  async save(userId, lang, patch) {
    await getDb()
      .insert(learningPaths)
      .values({ userId, lang, ...patch })
      .onConflictDoUpdate({
        target: [learningPaths.userId, learningPaths.lang],
        set: { ...patch, updatedAt: new Date() },
      });
  },
};
