import type { LearningPathRepository } from "@polyglot/core";
import { eq } from "drizzle-orm";
import { getDb } from "../connection.js";
import { learningPaths } from "../schema.js";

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
};
