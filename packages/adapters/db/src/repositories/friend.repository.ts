import {
  type FriendRepository,
  type Friendship,
  inviteOf,
  isClimbToken,
  isWordToken,
  readMonster,
} from "@polyglot/core";
import { and, count, desc, eq, gt, inArray, ne, or, sql } from "drizzle-orm";
import { getDb } from "../connection.js";
import { climbCompanions, friendInvites, friendships, learnerProfiles, users, wordLinks } from "../schema.js";

const inPair = (userId: number) => or(eq(friendships.lowUserId, userId), eq(friendships.highUserId, userId));

export const friendRepository: FriendRepository = {
  async list(userId) {
    const otherId = sql`case when ${friendships.lowUserId} = ${userId} then ${friendships.highUserId} else ${friendships.lowUserId} end`;
    const rows = await getDb()
      .select({
        userId: users.id,
        nickname: learnerProfiles.nickname,
        monster: learnerProfiles.monster,
        requestedBy: friendships.requestedBy,
        status: friendships.status,
      })
      .from(friendships)
      .innerJoin(users, and(eq(users.id, otherId), eq(users.isActive, true)))
      .innerJoin(learnerProfiles, eq(learnerProfiles.userId, users.id))
      .where(inPair(userId))
      .orderBy(desc(friendships.updatedAt), users.id);
    return rows.map((row) => ({ ...row, monster: readMonster(row.monster) }));
  },

  async countIncoming(userId) {
    const rows = await getDb()
      .select({ value: count() })
      .from(friendships)
      .innerJoin(users, and(eq(users.id, friendships.requestedBy), eq(users.isActive, true)))
      .where(and(inPair(userId), ne(friendships.requestedBy, userId), eq(friendships.status, "waiting")));
    return rows[0]?.value ?? 0;
  },

  async findByNickname(nicknameKey) {
    const rows = await getDb()
      .select({ userId: users.id })
      .from(learnerProfiles)
      .innerJoin(users, and(eq(users.id, learnerProfiles.userId), eq(users.isActive, true)))
      .where(eq(learnerProfiles.nicknameKey, nicknameKey))
      .limit(1);
    return rows[0]?.userId ?? null;
  },

  async change(userId, otherId, decide) {
    const pair = { lowUserId: Math.min(userId, otherId), highUserId: Math.max(userId, otherId) };
    const samePair = and(eq(friendships.lowUserId, pair.lowUserId), eq(friendships.highUserId, pair.highUserId));
    await getDb().transaction(async (tx) => {
      // Both people, always in id order: a pair with no row yet has nothing else to lock, and the order rules out a
      // deadlock. "no key update" leaves their other work (saving a word points at the user row) free to go on.
      const people = await tx
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.id, [userId, otherId]))
        .orderBy(users.id)
        .for("no key update");
      if (people.length < 2) return;
      const [row] = await tx.select().from(friendships).where(samePair);
      const [asked] = await tx
        .select({ value: count() })
        .from(friendships)
        .where(and(eq(friendships.requestedBy, userId), inArray(friendships.status, ["waiting", "declined"])));
      const current: Friendship | null = row ? { requestedBy: row.requestedBy, status: row.status } : null;
      const next = decide(current, asked?.value ?? 0);
      if (next === current) return;
      // Neither climbs beside a person who is no longer a friend, nor would after becoming friends anew.
      if (current?.status === "friends" && next?.status !== "friends") {
        await tx
          .delete(climbCompanions)
          .where(
            and(
              inArray(climbCompanions.userId, [userId, otherId]),
              inArray(climbCompanions.friendId, [userId, otherId]),
            ),
          );
      }
      if (!next) {
        await tx.delete(friendships).where(samePair);
        return;
      }
      const values = { requestedBy: next.requestedBy, status: next.status, updatedAt: new Date() };
      await tx
        .insert(friendships)
        .values({ ...pair, ...values })
        .onConflictDoUpdate({ target: [friendships.lowUserId, friendships.highUserId], set: values });
    });
  },

  async keepInvite(userId, newToken, expiresAt, now, climb = false) {
    const works = sql`${friendInvites.expiresAt} > ${now.toISOString()}::timestamptz`;
    // One statement, so two taps at once end with one link.
    const rows = await getDb()
      .insert(friendInvites)
      .values({ userId, token: newToken, expiresAt, climb })
      .onConflictDoUpdate({
        target: friendInvites.userId,
        set: {
          token: sql`case when ${works} then ${friendInvites.token} else ${newToken} end`,
          climb: sql`(${works} and ${friendInvites.climb}) or ${climb}`,
          expiresAt,
        },
      })
      .returning({ token: friendInvites.token });
    return rows[0]?.token ?? newToken;
  },

  async findInviter(token, now) {
    const person = { userId: users.id, nickname: learnerProfiles.nickname, monster: learnerProfiles.monster };
    if (isWordToken(token)) {
      const [row] = await getDb()
        .select({ ...person, linkId: wordLinks.id, word: wordLinks.word })
        .from(wordLinks)
        .innerJoin(users, and(eq(users.id, wordLinks.userId), eq(users.isActive, true)))
        .innerJoin(learnerProfiles, eq(learnerProfiles.userId, users.id))
        .where(and(eq(wordLinks.token, token), gt(wordLinks.expiresAt, now)))
        .limit(1);
      if (!row) return null;
      const { linkId, word, monster, ...rest } = row;
      return { ...rest, monster: readMonster(monster), wordLink: { id: linkId, word }, climb: false };
    }
    const rows = await getDb()
      .select({ ...person, climb: friendInvites.climb })
      .from(friendInvites)
      .innerJoin(users, and(eq(users.id, friendInvites.userId), eq(users.isActive, true)))
      .innerJoin(learnerProfiles, eq(learnerProfiles.userId, users.id))
      .where(and(eq(friendInvites.token, inviteOf(token)), gt(friendInvites.expiresAt, now)))
      .limit(1);
    const row = rows[0];
    return row
      ? { ...row, monster: readMonster(row.monster), wordLink: null, climb: row.climb && isClimbToken(token) }
      : null;
  },

  async dropInvites(userId) {
    await getDb().delete(friendInvites).where(eq(friendInvites.userId, userId));
    await getDb().delete(wordLinks).where(eq(wordLinks.userId, userId));
  },
};
