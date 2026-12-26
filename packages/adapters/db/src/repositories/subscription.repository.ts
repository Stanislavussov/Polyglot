import { TRIAL_PROVIDER, UNBILLED_PROVIDERS } from "@polyglot/core";
import { and, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb, inTransaction } from "../connection.js";
import type { Subscription, SubscriptionStatus } from "../schema.js";
import { subscriptions, users } from "../schema.js";

export type { Subscription, SubscriptionStatus };

export interface CreateSubscriptionInput {
  userId: number;
  plan: string;
  currentPeriodEnd: Date;
  provider?: string;
  externalId?: string | null;
  replacesId?: number | null;
  /** Supplied when it must share a clock with `currentPeriodEnd`; otherwise `now()`. */
  createdAt?: Date;
}

export const subscriptionRepository = {
  async withPlanLock<T>(userId: number, change: () => Promise<T>): Promise<T> {
    return inTransaction(async () => {
      // The row a promo gift locks too. NO KEY: inserts that only reference the user are not held up.
      await getDb().select({ id: users.id }).from(users).where(eq(users.id, userId)).for("no key update");
      return change();
    });
  },

  async findById(id: number): Promise<Subscription | null> {
    const [row] = await getDb().select().from(subscriptions).where(eq(subscriptions.id, id)).limit(1);
    return row ?? null;
  },

  async create(input: CreateSubscriptionInput): Promise<Subscription> {
    const db = getDb();
    const [row] = await db
      .insert(subscriptions)
      .values({
        userId: input.userId,
        plan: input.plan,
        currentPeriodEnd: input.currentPeriodEnd,
        provider: input.provider ?? "mock",
        externalId: input.externalId ?? null,
        replacesId: input.replacesId ?? null,
        status: "active",
        ...(input.createdAt && { createdAt: input.createdAt }),
      })
      .returning();
    return row!;
  },

  async findActiveByUser(userId: number): Promise<Subscription | null> {
    const db = getDb();
    const rows = await db
      .select()
      .from(subscriptions)
      .where(and(eq(subscriptions.userId, userId), eq(subscriptions.status, "active")))
      .orderBy(desc(subscriptions.id))
      .limit(1);
    return rows[0] ?? null;
  },

  /**
   * Any trial row this user has ever held, in any status — the once-per-account
   * guard for the onboarding trial. Status is deliberately not filtered: a spent
   * trial is still spent.
   */
  async findTrialByUser(userId: number): Promise<Subscription | null> {
    const db = getDb();
    const rows = await db
      .select()
      .from(subscriptions)
      .where(and(eq(subscriptions.userId, userId), eq(subscriptions.provider, TRIAL_PROVIDER)))
      .orderBy(desc(subscriptions.id))
      .limit(1);
    return rows[0] ?? null;
  },

  async findUnbilledEnd(userId: number): Promise<Date | null> {
    const [row] = await getDb()
      .select({ end: subscriptions.currentPeriodEnd })
      .from(subscriptions)
      .where(and(eq(subscriptions.userId, userId), inArray(subscriptions.provider, [...UNBILLED_PROVIDERS])))
      .orderBy(desc(subscriptions.currentPeriodEnd))
      .limit(1);
    return row?.end ?? null;
  },

  /** Trial rows ending inside the window — the lifecycle sweep set (any status). */
  async findTrialsEndingBetween(since: Date, cutoff: Date): Promise<Subscription[]> {
    const db = getDb();
    return db
      .select()
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.provider, TRIAL_PROVIDER),
          gte(subscriptions.currentPeriodEnd, since),
          lte(subscriptions.currentPeriodEnd, cutoff),
        ),
      );
  },

  /** Active subscriptions whose paid period has ended by `now` — the cron sweep set. */
  async findExpired(now: Date): Promise<Subscription[]> {
    const db = getDb();
    return db
      .select()
      .from(subscriptions)
      .where(and(eq(subscriptions.status, "active"), lte(subscriptions.currentPeriodEnd, now)));
  },

  async findReplacements(id: number): Promise<Subscription[]> {
    return getDb().select().from(subscriptions).where(eq(subscriptions.replacesId, id));
  },

  async extend(id: number, newPeriodEnd: Date): Promise<void> {
    const db = getDb();
    await db
      .update(subscriptions)
      .set({ currentPeriodEnd: newPeriodEnd, updatedAt: new Date() })
      .where(and(eq(subscriptions.id, id), eq(subscriptions.status, "active")));
  },

  async updateStatus(id: number, status: SubscriptionStatus): Promise<void> {
    const db = getDb();
    await db.update(subscriptions).set({ status, updatedAt: new Date() }).where(eq(subscriptions.id, id));
  },

  async changePlan(id: number, plan: string): Promise<void> {
    await getDb().update(subscriptions).set({ plan, updatedAt: new Date() }).where(eq(subscriptions.id, id));
  },

  async setRenewalCanceledAt(id: number, at: Date | null): Promise<void> {
    const db = getDb();
    await db
      .update(subscriptions)
      .set({ renewalCanceledAt: at, updatedAt: new Date() })
      .where(eq(subscriptions.id, id));
  },
};
