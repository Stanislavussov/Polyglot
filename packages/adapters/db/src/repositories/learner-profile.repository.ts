import { type LearnerProfile, type LearnerProfileRepository, readMonster } from "@polyglot/core";
import { eq } from "drizzle-orm";
import { getDb } from "../connection.js";
import { learnerProfiles } from "../schema.js";

const UNIQUE_VIOLATION = "23505";

// Drizzle wraps the driver's error, so its code sits on the cause.
function isUniqueViolation(error: unknown): boolean {
  for (let current = error; current instanceof Error; current = current.cause) {
    if ("code" in current && current.code === UNIQUE_VIOLATION) return true;
  }
  return false;
}

export const learnerProfileRepository: LearnerProfileRepository = {
  async get(userId: number): Promise<LearnerProfile | null> {
    const rows = await getDb().select().from(learnerProfiles).where(eq(learnerProfiles.userId, userId)).limit(1);
    const row = rows[0];
    return row ? { nickname: row.nickname, monster: readMonster(row.monster) } : null;
  },

  async create(userId, { nickname, nicknameKey, monster }) {
    // No conflict target: the learner's own row and somebody else's name both mean "leave it".
    await getDb().insert(learnerProfiles).values({ userId, nickname, nicknameKey, monster }).onConflictDoNothing();
  },

  async showsProgress(userId) {
    const rows = await getDb()
      .select({ shown: learnerProfiles.showsProgress })
      .from(learnerProfiles)
      .where(eq(learnerProfiles.userId, userId));
    return rows[0]?.shown ?? false;
  },

  async setShowsProgress(userId, shown) {
    await getDb().update(learnerProfiles).set({ showsProgress: shown }).where(eq(learnerProfiles.userId, userId));
  },

  async save(userId, { nickname, nicknameKey, monster }) {
    const values = { nickname, nicknameKey, monster, updatedAt: new Date() };
    try {
      await getDb()
        .insert(learnerProfiles)
        .values({ userId, ...values })
        .onConflictDoUpdate({ target: learnerProfiles.userId, set: values });
      return "saved";
    } catch (error) {
      if (isUniqueViolation(error)) return "nickname_taken";
      throw error;
    }
  },
};
