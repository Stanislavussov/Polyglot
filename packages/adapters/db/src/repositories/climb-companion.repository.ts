import type { ClimbCompanionRepository, ClimbConsent } from "@polyglot/core";
import { and, count, eq, isNull, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "../connection.js";
import { climbCompanions, friendships, users } from "../schema.js";

const said = (userId: number, friendId: number) =>
  and(eq(climbCompanions.userId, userId), eq(climbCompanions.friendId, friendId));

export const climbCompanionRepository: ClimbCompanionRepository = {
  async list(userId) {
    const rows = await getDb()
      .select()
      .from(climbCompanions)
      .where(or(eq(climbCompanions.userId, userId), eq(climbCompanions.friendId, userId)));
    const consents = new Map<number, ClimbConsent>();
    for (const row of rows) {
      const mine = row.userId === userId;
      const friendId = mine ? row.friendId : row.userId;
      const known = consents.get(friendId) ?? { friendId, mine: null, theirs: null };
      consents.set(friendId, { ...known, [mine ? "mine" : "theirs"]: row.yes });
    }
    return [...consents.values()];
  },

  async answer(userId, friendId, yes) {
    const values = { yes, answeredAt: new Date() };
    await getDb()
      .insert(climbCompanions)
      .values({ userId, friendId, ...values })
      .onConflictDoUpdate({ target: [climbCompanions.userId, climbCompanions.friendId], set: values });
  },

  async forget(userId, friendId) {
    await getDb()
      .delete(climbCompanions)
      .where(or(said(userId, friendId), and(said(friendId, userId), eq(climbCompanions.yes, true))));
  },

  async countAsks(userId) {
    const answers = alias(climbCompanions, "answers");
    const rows = await getDb()
      .select({ value: count() })
      .from(climbCompanions)
      .innerJoin(users, and(eq(users.id, climbCompanions.userId), eq(users.isActive, true)))
      .innerJoin(
        friendships,
        and(
          eq(friendships.status, "friends"),
          or(
            and(eq(friendships.lowUserId, climbCompanions.userId), eq(friendships.highUserId, userId)),
            and(eq(friendships.lowUserId, userId), eq(friendships.highUserId, climbCompanions.userId)),
          ),
        ),
      )
      .leftJoin(answers, and(eq(answers.userId, userId), eq(answers.friendId, climbCompanions.userId)))
      .where(and(eq(climbCompanions.friendId, userId), eq(climbCompanions.yes, true), isNull(answers.userId)));
    return rows[0]?.value ?? 0;
  },
};
