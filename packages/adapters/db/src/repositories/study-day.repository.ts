import type { StudyDayRepository } from "@polyglot/core";
import { and, count, eq, gte, max } from "drizzle-orm";
import { getDb } from "../connection.js";
import { studyDays } from "../schema.js";

export const studyDayRepository: StudyDayRepository = {
  async summary(userId) {
    const [row] = await getDb()
      .select({ count: count(), last: max(studyDays.day) })
      .from(studyDays)
      .where(eq(studyDays.userId, userId));
    return { count: row?.count ?? 0, last: row?.last ?? null };
  },

  async since(userId, day) {
    const rows = await getDb()
      .select({ day: studyDays.day })
      .from(studyDays)
      .where(and(eq(studyDays.userId, userId), gte(studyDays.day, day)));
    return rows.map((row) => row.day);
  },

  async add(userId, days) {
    if (days.length === 0) return;
    await getDb()
      .insert(studyDays)
      .values(days.map((day) => ({ userId, day })))
      .onConflictDoNothing();
  },
};
