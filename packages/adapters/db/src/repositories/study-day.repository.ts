import type { StudyDayRepository } from "@polyglot/core";
import { count, eq, max } from "drizzle-orm";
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

  async add(userId, days) {
    if (days.length === 0) return;
    await getDb()
      .insert(studyDays)
      .values(days.map((day) => ({ userId, day })))
      .onConflictDoNothing();
  },
};
