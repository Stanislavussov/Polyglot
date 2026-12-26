import type { LearningPathRepository } from "@polyglot/core";
import { eq, isNull, lte, or } from "drizzle-orm";
import { getDb } from "../connection.js";
import { learningPaths } from "../schema.js";

export const learningPathRepository: LearningPathRepository = {
  async list(userId) {
    const { lang, minutes, steps, practicedOn, startedOn, advisedAt, advice, monthAt, month } = learningPaths;
    const { note, shortDays, shortFrom } = learningPaths;
    return getDb()
      .select({
        lang,
        minutes,
        steps,
        practicedOn,
        startedOn,
        advisedAt,
        advice,
        monthAt,
        month,
        note,
        shortDays,
        shortFrom,
      })
      .from(learningPaths)
      .where(eq(learningPaths.userId, userId));
  },

  async claimSummary(userId, lang, span, now, last) {
    const taken = span === "week" ? { advisedAt: now } : { monthAt: now };
    const saidAt = span === "week" ? learningPaths.advisedAt : learningPaths.monthAt;
    const claimed = await getDb()
      .insert(learningPaths)
      .values({ userId, lang, ...taken })
      .onConflictDoUpdate({
        target: [learningPaths.userId, learningPaths.lang],
        set: taken,
        setWhere: or(isNull(saidAt), lte(saidAt, last)),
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
