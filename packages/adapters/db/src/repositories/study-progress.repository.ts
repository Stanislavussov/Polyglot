import type { StudyProgressRepository } from "@polyglot/core";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "../connection.js";
import { grammarTopics, studyProgress } from "../schema.js";

export const studyProgressRepository: StudyProgressRepository = {
  async list(userId, lang) {
    const { lessonId, part, answers, finishedDay } = studyProgress;
    return getDb()
      .select({ lessonId, part, answers, finishedDay })
      .from(studyProgress)
      .where(and(eq(studyProgress.userId, userId), eq(studyProgress.lang, lang)));
  },

  async save(userId, lang, { lessonId, part, answers, hash, plan, finishedDay }) {
    return getDb().transaction(async (tx) => {
      const key = { userId, lang, lessonId };
      await tx
        .insert(studyProgress)
        .values({ ...key, part: 0, contentHash: hash, plan })
        .onConflictDoNothing();
      const mine = and(
        eq(studyProgress.userId, userId),
        eq(studyProgress.lang, lang),
        eq(studyProgress.lessonId, lessonId),
      );
      // The lock makes "who finished it" one answer for two devices sending at once.
      const [before] = await tx
        .select({ finishedDay: studyProgress.finishedDay })
        .from(studyProgress)
        .where(mine)
        .for("update");
      await tx
        .update(studyProgress)
        .set({
          part: sql`greatest(${studyProgress.part}, ${part})`,
          answers: sql`${studyProgress.answers} || ${JSON.stringify(answers)}::jsonb`,
          contentHash: hash,
          ...(before?.finishedDay ? {} : { finishedDay }),
        })
        .where(mine);
      return { finished: finishedDay !== null && !before?.finishedDay };
    });
  },

  async topicStates(userId, lang) {
    const { topicId, step, dueOn, weak } = grammarTopics;
    return getDb()
      .select({ topicId, step, dueOn, weak })
      .from(grammarTopics)
      .where(and(eq(grammarTopics.userId, userId), eq(grammarTopics.lang, lang)));
  },

  async saveTopicState(userId, lang, state, from) {
    const db = getDb();
    if (!from) {
      const added = await db
        .insert(grammarTopics)
        .values({ userId, lang, ...state })
        .onConflictDoNothing()
        .returning({ topicId: grammarTopics.topicId });
      return added.length > 0;
    }
    const { topicId, ...next } = state;
    const changed = await db
      .update(grammarTopics)
      .set(next)
      .where(
        and(
          eq(grammarTopics.userId, userId),
          eq(grammarTopics.lang, lang),
          eq(grammarTopics.topicId, topicId),
          eq(grammarTopics.step, from.step),
          from.dueOn === null ? isNull(grammarTopics.dueOn) : eq(grammarTopics.dueOn, from.dueOn),
        ),
      )
      .returning({ topicId: grammarTopics.topicId });
    return changed.length > 0;
  },
};
