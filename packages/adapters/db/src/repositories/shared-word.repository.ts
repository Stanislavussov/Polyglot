import type { SharedWord, SharedWordRepository } from "@polyglot/core";
import { and, count, desc, eq, gte, isNull, lt, or, sql } from "drizzle-orm";
import { getDb } from "../connection.js";
import { friendships, sharedWords, users, vocabularyEntries } from "../schema.js";

const columns = {
  id: sharedWords.id,
  senderId: sharedWords.senderId,
  receiverId: sharedWords.receiverId,
  original: sharedWords.original,
  sourceLang: sharedWords.sourceLang,
  inputType: sharedWords.inputType,
  emoji: sharedWords.emoji,
  translations: sharedWords.translations,
  reaction: sharedWords.reaction,
  // A word removed from the dictionary is switched off, not deleted: Save has to be offered again.
  saved: sql<boolean>`coalesce(${vocabularyEntries.isActive}, false)`,
  createdAt: sharedWords.createdAt,
};

const select = () =>
  getDb()
    .select(columns)
    .from(sharedWords)
    .leftJoin(vocabularyEntries, eq(vocabularyEntries.id, sharedWords.savedEntryId));

const sentTo = (senderId: number, receiverId: number) =>
  and(eq(sharedWords.senderId, senderId), eq(sharedWords.receiverId, receiverId));

export const sharedWordRepository: SharedWordRepository = {
  async send(senderId, receiverId, word, limit): Promise<SharedWord | null> {
    return getDb().transaction(async (tx) => {
      // One sender's words go in one by one, so a burst cannot pass the limit together.
      await tx.select({ id: users.id }).from(users).where(eq(users.id, senderId)).for("no key update");
      const [sent] = await tx
        .select({ value: count() })
        .from(sharedWords)
        .where(and(eq(sharedWords.senderId, senderId), gte(sharedWords.createdAt, limit.since)));
      if ((sent?.value ?? 0) >= limit.words) return null;
      const [row] = await tx
        .insert(sharedWords)
        .values({ senderId, receiverId, ...word })
        .returning();
      return row ? { ...row, saved: false } : null;
    });
  },

  async find(id) {
    const rows = await select().where(eq(sharedWords.id, id));
    return rows[0] ?? null;
  },

  async history(userId, otherId, beforeId, limit) {
    return select()
      .where(
        and(
          or(sentTo(userId, otherId), sentTo(otherId, userId)),
          beforeId === null ? undefined : lt(sharedWords.id, beforeId),
        ),
      )
      .orderBy(desc(sharedWords.id))
      .limit(limit);
  },

  async setTranslations(id, translations) {
    await getDb().update(sharedWords).set({ translations }).where(eq(sharedWords.id, id));
  },

  async setReaction(id, reaction) {
    await getDb().update(sharedWords).set({ reaction }).where(eq(sharedWords.id, id));
  },

  async setSavedEntry(id, savedEntryId) {
    await getDb().update(sharedWords).set({ savedEntryId }).where(eq(sharedWords.id, id));
  },

  async markSeen(receiverId, senderId) {
    await getDb()
      .update(sharedWords)
      .set({ seenAt: new Date() })
      .where(and(sentTo(senderId, receiverId), isNull(sharedWords.seenAt)));
  },

  async countUnseen(receiverId) {
    const rows = await getDb()
      .select({ senderId: sharedWords.senderId, value: count() })
      .from(sharedWords)
      .innerJoin(users, and(eq(users.id, sharedWords.senderId), eq(users.isActive, true)))
      .innerJoin(
        friendships,
        and(
          eq(friendships.status, "friends"),
          eq(friendships.lowUserId, sql`least(${sharedWords.senderId}, ${sharedWords.receiverId})`),
          eq(friendships.highUserId, sql`greatest(${sharedWords.senderId}, ${sharedWords.receiverId})`),
        ),
      )
      .where(and(eq(sharedWords.receiverId, receiverId), isNull(sharedWords.seenAt)))
      .groupBy(sharedWords.senderId);
    return new Map(rows.map((row) => [row.senderId, row.value]));
  },
};
