import type { LookupHistoryRepository, LookupVisit } from "@polyglot/core";
import { and, desc, eq, inArray, isNull, lt } from "drizzle-orm";
import { getDb } from "../connection.js";
import { lookupHistory } from "../schema.js";

const MAX_VISITS_PER_LEARNER = 1000;

const sameWord = (userId: number, { text, url }: Pick<LookupVisit, "text" | "url">) =>
  and(
    eq(lookupHistory.userId, userId),
    eq(lookupHistory.text, text),
    url === null ? isNull(lookupHistory.url) : eq(lookupHistory.url, url),
  );

export const lookupHistoryRepository: LookupHistoryRepository = {
  async add(userId, visit) {
    await getDb().transaction(async (tx) => {
      await tx.delete(lookupHistory).where(sameWord(userId, visit));
      await tx.insert(lookupHistory).values({ userId, ...visit });
      const beyond = tx
        .select({ id: lookupHistory.id })
        .from(lookupHistory)
        .where(eq(lookupHistory.userId, userId))
        .orderBy(desc(lookupHistory.id))
        .offset(MAX_VISITS_PER_LEARNER);
      await tx.delete(lookupHistory).where(inArray(lookupHistory.id, beyond));
    });
  },

  async list(userId, limit, beforeId) {
    return getDb()
      .select()
      .from(lookupHistory)
      .where(and(eq(lookupHistory.userId, userId), beforeId === undefined ? undefined : lt(lookupHistory.id, beforeId)))
      .orderBy(desc(lookupHistory.id))
      .limit(limit);
  },

  async remove(userId, id) {
    await getDb()
      .delete(lookupHistory)
      .where(and(eq(lookupHistory.userId, userId), eq(lookupHistory.id, id)));
  },

  async removeWord(userId, word) {
    await getDb().delete(lookupHistory).where(sameWord(userId, word));
  },

  async clear(userId) {
    await getDb().delete(lookupHistory).where(eq(lookupHistory.userId, userId));
  },
};
