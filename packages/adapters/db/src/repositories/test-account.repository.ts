import type { TestAccount, TestAccountRepository, User } from "@polyglot/core";
import { and, desc, eq, inArray, lt, ne, notExists } from "drizzle-orm";
import { getDb } from "../connection.js";
import { payments, testAccounts, users } from "../schema.js";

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
  async create(ownerId: number): Promise<User> {
    return getDb().transaction(async (tx) => {
      const [user] = await tx.insert(users).values({ username: TEST_USERNAME }).returning();
      await tx.insert(testAccounts).values({ userId: user!.id, ownerId });
      return user!;
    });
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

  async remove(id: number, ownerId: number): Promise<"removed" | "paid" | "missing"> {
    const db = getDb();
    const own = await db
      .select({ id: testAccounts.userId })
      .from(testAccounts)
      .where(and(eq(testAccounts.userId, id), eq(testAccounts.ownerId, ownerId)));
    if (own.length === 0) return "missing";
    const gone = await db
      .delete(users)
      .where(and(eq(users.id, id), unpaid()))
      .returning({ id: users.id });
    return gone.length > 0 ? "removed" : "paid";
  },

  async removeCreatedBefore(date: Date): Promise<number> {
    const db = getDb();
    const old = db.select({ id: testAccounts.userId }).from(testAccounts).where(lt(testAccounts.createdAt, date));
    const gone = await db
      .delete(users)
      .where(and(inArray(users.id, old), unpaid()))
      .returning({ id: users.id });
    return gone.length;
  },
};
