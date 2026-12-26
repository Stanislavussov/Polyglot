import type { TestAccount, TestAccountLink, TestAccountRepository, TestAccountStart, User } from "@polyglot/core";
import { and, desc, eq, gt, inArray, isNotNull, lt, ne, notExists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "../connection.js";
import { payments, subscriptions, testAccounts, users } from "../schema.js";

/** So that the admin panel's user list tells them from people. */
const TEST_USERNAME = "test_account";

// Deleting the user cascades to payments, and a real charge, or one still under way, must stay on the books.
const unpaid = () =>
  notExists(
    getDb()
      .select({ id: payments.id })
      .from(payments)
      .where(and(eq(payments.userId, users.id), ne(payments.status, "failed"))),
  );

export const testAccountRepository: TestAccountRepository = {
  async create(ownerId: number, start?: TestAccountStart): Promise<User> {
    return getDb().transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ username: TEST_USERNAME, subscriptionPlan: start?.plan })
        .returning();
      await tx.insert(testAccounts).values({ userId: user!.id, ownerId });
      if (start) await tx.insert(subscriptions).values({ ...start.period, userId: user!.id });
      return user!;
    });
  },

  async isTestAccount(userId: number): Promise<boolean> {
    const rows = await getDb()
      .select({ id: testAccounts.userId })
      .from(testAccounts)
      .where(eq(testAccounts.userId, userId));
    return rows.length > 0;
  },

  async listForOwner(ownerId: number): Promise<TestAccount[]> {
    return getDb()
      .select({
        id: users.id,
        plan: users.subscriptionPlan,
        onboarded: users.onboarded,
        createdAt: testAccounts.createdAt,
      })
      .from(testAccounts)
      .innerJoin(users, eq(users.id, testAccounts.userId))
      .where(eq(testAccounts.ownerId, ownerId))
      .orderBy(desc(users.id));
  },

  async listAll(now: Date) {
    const owners = alias(users, "owners");
    const rows = await getDb()
      .select({
        id: users.id,
        plan: users.subscriptionPlan,
        onboarded: users.onboarded,
        createdAt: testAccounts.createdAt,
        owner: {
          id: owners.id,
          username: owners.username,
          hasTelegram: sql<boolean>`${owners.telegramId} is not null`,
        },
        token: testAccounts.linkToken,
        expiresAt: testAccounts.linkExpiresAt,
      })
      .from(testAccounts)
      .innerJoin(users, eq(users.id, testAccounts.userId))
      .innerJoin(owners, eq(owners.id, testAccounts.ownerId))
      .orderBy(desc(users.id));
    return rows.map(({ token, expiresAt, ...account }) => ({
      ...account,
      link: token && expiresAt && expiresAt > now ? { token, expiresAt } : null,
    }));
  },

  async listOwners() {
    return getDb()
      .select({ id: users.id, username: users.username, hasTelegram: sql<boolean>`${users.telegramId} is not null` })
      .from(users)
      .where(and(eq(users.audienceGroup, "admin"), eq(users.isActive, true)))
      .orderBy(users.id);
  },

  async setLink(id: number, link: TestAccountLink): Promise<boolean> {
    const rows = await getDb()
      .update(testAccounts)
      .set({ linkToken: link.token, linkExpiresAt: link.expiresAt, linkUntold: true })
      .where(eq(testAccounts.userId, id))
      .returning({ id: testAccounts.userId });
    return rows.length > 0;
  },

  async takeLink(token: string, now: Date): Promise<number | null> {
    const rows = await getDb()
      .update(testAccounts)
      .set({ linkToken: null, linkExpiresAt: null, linkUntold: false })
      .where(and(eq(testAccounts.linkToken, token), gt(testAccounts.linkExpiresAt, now)))
      .returning({ id: testAccounts.userId });
    return rows[0]?.id ?? null;
  },

  async takeUntoldLinks(now: Date) {
    const rows = await getDb()
      .update(testAccounts)
      .set({ linkUntold: false })
      .where(
        and(eq(testAccounts.linkUntold, true), isNotNull(testAccounts.linkToken), gt(testAccounts.linkExpiresAt, now)),
      )
      .returning({ id: testAccounts.userId, ownerId: testAccounts.ownerId, token: testAccounts.linkToken });
    return rows.flatMap(({ token, ...row }) => (token ? [{ ...row, token }] : []));
  },

  async remove(id: number, ownerId?: number): Promise<"removed" | "paid" | "missing"> {
    const db = getDb();
    const found = await db
      .select({ id: testAccounts.userId })
      .from(testAccounts)
      .where(and(eq(testAccounts.userId, id), ownerId === undefined ? undefined : eq(testAccounts.ownerId, ownerId)));
    if (found.length === 0) return "missing";
    const gone = await db
      .delete(users)
      .where(and(eq(users.id, id), unpaid()))
      .returning({ id: users.id });
    return gone.length > 0 ? "removed" : "paid";
  },

  async removeAll(date?: Date): Promise<number> {
    const db = getDb();
    const chosen = db
      .select({ id: testAccounts.userId })
      .from(testAccounts)
      .where(date && lt(testAccounts.createdAt, date));
    const gone = await db
      .delete(users)
      .where(and(inArray(users.id, chosen), unpaid()))
      .returning({ id: users.id });
    return gone.length;
  },
};
