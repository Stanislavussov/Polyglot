import type { SharedWord, SharedWordRepository } from "@polyglot/core";
import { and, count, desc, eq, gt, gte, isNotNull, isNull, lt, lte, notExists, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "../connection.js";
import { friendships, sharedWords, users, vocabularyEntries, wordLinks } from "../schema.js";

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

const pair = { senderId: sharedWords.senderId, receiverId: sharedWords.receiverId };

const select = () =>
  getDb()
    .select(columns)
    .from(sharedWords)
    .leftJoin(vocabularyEntries, eq(vocabularyEntries.id, sharedWords.savedEntryId));

const sentTo = (senderId: number, receiverId: number) =>
  and(eq(sharedWords.senderId, senderId), eq(sharedWords.receiverId, receiverId));

const stillFriends = and(
  eq(friendships.status, "friends"),
  eq(friendships.lowUserId, sql`least(${sharedWords.senderId}, ${sharedWords.receiverId})`),
  eq(friendships.highUserId, sql`greatest(${sharedWords.senderId}, ${sharedWords.receiverId})`),
);

/** By the database's own clock, which wrote the times: the bot's may be a second off. */
const ago = (ms: number) => sql`now() - ${ms} * interval '1 millisecond'`;

export const sharedWordRepository: SharedWordRepository = {
  async send(senderId, receiverId, word, limit): Promise<SharedWord | null> {
    return getDb().transaction(async (tx) => {
      // One sender's words go in one by one, so a burst cannot pass the limit together.
      await tx.select({ id: users.id }).from(users).where(eq(users.id, senderId)).for("no key update");
      const [sent] = await tx
        .select({ value: count() })
        .from(sharedWords)
        .where(
          and(
            eq(sharedWords.senderId, senderId),
            gte(sharedWords.createdAt, limit.since),
            // Words people took from a link were not sent one by one: a popular link must not use up the sender's day.
            isNull(sharedWords.linkId),
          ),
        );
      if ((sent?.value ?? 0) >= limit.words) return null;
      const [row] = await tx
        .insert(sharedWords)
        .values({ senderId, receiverId, ...word })
        .returning();
      return row ? { ...row, saved: false } : null;
    });
  },

  async keepLink(senderId, word, newToken, expiresAt, now, limit) {
    return getDb().transaction(async (tx) => {
      // As in `send`: one at a time, so two taps at once end with one link.
      await tx.select({ id: users.id }).from(users).where(eq(users.id, senderId)).for("no key update");
      const [kept] = await tx
        .select({ id: wordLinks.id, token: wordLinks.token })
        .from(wordLinks)
        .where(and(eq(wordLinks.userId, senderId), eq(wordLinks.word, word), gt(wordLinks.expiresAt, now)))
        .limit(1);
      if (kept) {
        await tx.update(wordLinks).set({ expiresAt }).where(eq(wordLinks.id, kept.id));
        return kept.token;
      }
      const [made] = await tx
        .select({ value: count() })
        .from(wordLinks)
        .where(and(eq(wordLinks.userId, senderId), gte(wordLinks.createdAt, limit.since)));
      if ((made?.value ?? 0) >= limit.words) return null;
      await tx.delete(wordLinks).where(and(eq(wordLinks.userId, senderId), lt(wordLinks.expiresAt, now)));
      await tx.insert(wordLinks).values({ userId: senderId, token: newToken, word, expiresAt });
      return newToken;
    });
  },

  async takeFromLink(linkId, senderId, receiverId, word) {
    const [row] = await getDb()
      .insert(sharedWords)
      .values({ senderId, receiverId, linkId, ...word })
      .onConflictDoNothing({ target: [sharedWords.linkId, sharedWords.receiverId] })
      .returning();
    if (row) return { ...row, saved: false };
    const [taken] = await select().where(and(eq(sharedWords.linkId, linkId), eq(sharedWords.receiverId, receiverId)));
    if (!taken) throw new Error("The word link closed while its word was being taken");
    return taken;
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
    const [row] = await getDb().update(sharedWords).set({ translations }).where(eq(sharedWords.id, id)).returning(pair);
    return row ?? null;
  },

  async setReaction(id, reaction) {
    const [row] = await getDb()
      .update(sharedWords)
      .set({ reaction, reactionNewAt: reaction === null ? null : sql`now()` })
      .where(and(eq(sharedWords.id, id), sql`${sharedWords.reaction} is distinct from ${reaction}`))
      .returning(pair);
    return row ?? null;
  },

  async setSavedEntry(id, savedEntryId) {
    await getDb().update(sharedWords).set({ savedEntryId }).where(eq(sharedWords.id, id));
  },

  async markSeen(learnerId, friendId) {
    await getDb()
      .update(sharedWords)
      .set({ seenAt: new Date() })
      .where(and(sentTo(friendId, learnerId), isNull(sharedWords.seenAt)));
    await getDb()
      .update(sharedWords)
      .set({ reactionNewAt: null, reactionToldAt: null })
      .where(
        and(
          sentTo(learnerId, friendId),
          or(isNotNull(sharedWords.reactionNewAt), isNotNull(sharedWords.reactionToldAt)),
        ),
      );
  },

  async countUnseen(receiverId) {
    const rows = await getDb()
      .select({ senderId: sharedWords.senderId, value: count() })
      .from(sharedWords)
      .innerJoin(users, and(eq(users.id, sharedWords.senderId), eq(users.isActive, true)))
      .innerJoin(friendships, stillFriends)
      .where(and(eq(sharedWords.receiverId, receiverId), isNull(sharedWords.seenAt)))
      .groupBy(sharedWords.senderId);
    return new Map(rows.map((row) => [row.senderId, row.value]));
  },

  async countUnseenReactions(senderId) {
    const rows = await getDb()
      .select({ receiverId: sharedWords.receiverId, value: count() })
      .from(sharedWords)
      .innerJoin(users, and(eq(users.id, sharedWords.receiverId), eq(users.isActive, true)))
      .innerJoin(friendships, stillFriends)
      .where(and(eq(sharedWords.senderId, senderId), isNotNull(sharedWords.reactionNewAt)))
      .groupBy(sharedWords.receiverId);
    return new Map(rows.map((row) => [row.receiverId, row.value]));
  },

  async untoldPairs({ minAgeMs, maxAgeMs, quietMs }) {
    const receivers = alias(users, "receivers");
    const told = alias(sharedWords, "told");
    return getDb()
      .selectDistinct(pair)
      .from(sharedWords)
      .innerJoin(users, and(eq(users.id, sharedWords.senderId), eq(users.isActive, true)))
      .innerJoin(receivers, and(eq(receivers.id, sharedWords.receiverId), eq(receivers.isActive, true)))
      .innerJoin(friendships, stillFriends)
      .where(
        and(
          isNull(sharedWords.seenAt),
          isNull(sharedWords.toldAt),
          isNull(sharedWords.linkId),
          lte(sharedWords.createdAt, ago(minAgeMs)),
          gte(sharedWords.createdAt, ago(maxAgeMs)),
          notExists(
            getDb()
              .select({ id: told.id })
              .from(told)
              .where(
                and(
                  eq(told.senderId, sharedWords.senderId),
                  eq(told.receiverId, sharedWords.receiverId),
                  isNull(told.seenAt),
                  gt(told.toldAt, ago(quietMs)),
                ),
              ),
          ),
        ),
      );
  },

  async markTold(receiverId, senderId) {
    const rows = await getDb()
      .update(sharedWords)
      .set({ toldAt: sql`now()` })
      .where(
        and(
          senderId === undefined ? eq(sharedWords.receiverId, receiverId) : sentTo(senderId, receiverId),
          isNull(sharedWords.seenAt),
          isNull(sharedWords.toldAt),
          isNull(sharedWords.linkId),
        ),
      )
      .returning({ id: sharedWords.id, original: sharedWords.original, emoji: sharedWords.emoji });
    return rows.sort((a, b) => a.id - b.id);
  },

  async untoldReactionPairs({ minAgeMs, maxAgeMs, quietMs }) {
    const receivers = alias(users, "receivers");
    const told = alias(sharedWords, "told");
    return getDb()
      .selectDistinct(pair)
      .from(sharedWords)
      .innerJoin(users, and(eq(users.id, sharedWords.senderId), eq(users.isActive, true)))
      .innerJoin(receivers, and(eq(receivers.id, sharedWords.receiverId), eq(receivers.isActive, true)))
      .innerJoin(friendships, stillFriends)
      .where(
        and(
          isNull(sharedWords.reactionToldAt),
          lte(sharedWords.reactionNewAt, ago(minAgeMs)),
          gte(sharedWords.reactionNewAt, ago(maxAgeMs)),
          notExists(
            getDb()
              .select({ id: told.id })
              .from(told)
              .where(
                and(
                  eq(told.senderId, sharedWords.senderId),
                  eq(told.receiverId, sharedWords.receiverId),
                  gt(told.reactionToldAt, ago(quietMs)),
                ),
              ),
          ),
        ),
      );
  },

  async markReactionsTold(senderId, receiverId) {
    const rows = await getDb()
      .update(sharedWords)
      .set({ reactionToldAt: sql`now()` })
      .where(
        and(
          receiverId === undefined ? eq(sharedWords.senderId, senderId) : sentTo(senderId, receiverId),
          isNotNull(sharedWords.reactionNewAt),
          isNull(sharedWords.reactionToldAt),
        ),
      )
      .returning({ id: sharedWords.id, original: sharedWords.original, reaction: sharedWords.reaction });
    return rows.sort((a, b) => a.id - b.id);
  },
};
