import type { LearningPathRepository } from "@polyglot/core";
import { and, desc, eq, gte } from "drizzle-orm";
import { getDb } from "../connection.js";
import { learningPaths, pathCheckups } from "../schema.js";

export const learningPathRepository: LearningPathRepository = {
  async list(userId) {
    const { lang, minutes, steps, practicedOn, startedOn } = learningPaths;
    return getDb()
      .select({ lang, minutes, steps, practicedOn, startedOn })
      .from(learningPaths)
      .where(eq(learningPaths.userId, userId));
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

  async checkups(userId, since) {
    const { lang, day, note, answer, createdAt } = pathCheckups;
    return getDb()
      .select({ lang, day, note, answer, at: createdAt })
      .from(pathCheckups)
      .where(and(eq(pathCheckups.userId, userId), gte(createdAt, since)))
      .orderBy(desc(createdAt));
  },

  async claimCheckup(userId, lang, day, at) {
    const claimed = await getDb()
      .insert(pathCheckups)
      .values({ userId, lang, day, createdAt: at })
      .onConflictDoNothing()
      .returning({ day: pathCheckups.day });
    return claimed.length > 0;
  },

  async updateCheckup(userId, lang, day, patch) {
    await getDb()
      .update(pathCheckups)
      .set(patch)
      .where(and(eq(pathCheckups.userId, userId), eq(pathCheckups.lang, lang), eq(pathCheckups.day, day)));
  },
};
