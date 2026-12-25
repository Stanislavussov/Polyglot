import {
  addDays,
  type FeatureGrant,
  GIFT_PROVIDER,
  type GiftPlan,
  grantExpiry,
  type PromoActivation,
  type PromoCode,
  type PromoRepository,
  planGiftStart,
  refusePromoCode,
  UNBILLED_PROVIDERS,
} from "@polyglot/core";
import { and, asc, desc, eq, exists, gt, gte, inArray, isNull, lte, notInArray, or, sql } from "drizzle-orm";
import { getDb } from "../connection.js";
import { featureGrants, promoCodes, subscriptions, userMomentum, users } from "../schema.js";

export type PromoCodeInput = Pick<
  PromoCode,
  "code" | "features" | "limits" | "plan" | "days" | "maxActivations" | "validUntil"
>;

/** A code with what became of the people who used it. */
export interface PromoCodeSummary extends PromoCode {
  createdAt: Date;
  /** Access ended at least {@link AFTER_END_DAYS} days ago: the people the next number is about. */
  endedLongAgo: number;
  /** Of those, how many studied after that point. */
  stillStudying: number;
  /** Paid for a plan after activating. */
  bought: number;
}

/** "Did they stay without it?" is asked two weeks after the end, not on the day itself. */
const AFTER_END_DAYS = 14;

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

/** A given plan is open while its period runs: buying a plan or being given a better one retires that period. */
const openAt = (now: Date) =>
  and(
    or(isNull(featureGrants.expiresAt), gt(featureGrants.expiresAt, now)),
    or(
      isNull(featureGrants.plan),
      exists(
        getDb()
          .select({ one: sql`1` })
          .from(subscriptions)
          .where(and(eq(subscriptions.id, featureGrants.subscriptionId), eq(subscriptions.status, "active"))),
      ),
    ),
  );

/** Puts the person on the plan for `days`; null when they must keep what they have (see `planGiftStart`). */
async function openPlan(
  tx: Tx,
  userId: number,
  gift: { plan: GiftPlan; days: number },
  now: Date,
): Promise<{ subscriptionId: number; expiresAt: Date } | null> {
  // The same lock the progress reward takes, so two gifts landing at once cannot open two periods.
  const [user] = await tx
    .select({ plan: users.subscriptionPlan })
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  if (!user) return null;
  const [active] = await tx
    .select()
    .from(subscriptions)
    .where(and(eq(subscriptions.userId, userId), eq(subscriptions.status, "active")))
    .orderBy(desc(subscriptions.id))
    .limit(1);
  const start = planGiftStart({ plan: user.plan, active: active ?? null }, gift.plan, now);
  if (!start) return null;
  const expiresAt = addDays(start, gift.days);
  if (active) {
    await tx.update(subscriptions).set({ status: "expired", updatedAt: now }).where(eq(subscriptions.id, active.id));
  }
  const [period] = await tx
    .insert(subscriptions)
    .values({
      userId,
      plan: gift.plan,
      status: "active",
      provider: GIFT_PROVIDER,
      currentPeriodEnd: expiresAt,
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: subscriptions.id });
  if (!period) throw new Error("Plan gift returned no period");
  await tx.update(users).set({ subscriptionPlan: gift.plan }).where(eq(users.id, userId));
  return { subscriptionId: period.id, expiresAt };
}

type GrantTerms = Pick<PromoCode, "features" | "limits" | "plan" | "days">;

async function openGrant(
  tx: Tx,
  userId: number,
  { features, limits, plan, days }: GrantTerms,
  promoCode: string | null,
  now: Date,
): Promise<FeatureGrant | null> {
  let period: { subscriptionId: number | null; expiresAt: Date | null } | null;
  if (plan) {
    if (days === null) throw new Error("A given plan needs a number of days");
    period = await openPlan(tx, userId, { plan, days }, now);
  } else {
    period = { subscriptionId: null, expiresAt: grantExpiry(days, now) };
  }
  if (!period) return null;
  const [grant] = await tx
    .insert(featureGrants)
    .values({ userId, features, limits, plan, promoCode, grantedAt: now, ...period })
    .returning();
  if (!grant) throw new Error("Feature grant returned no row");
  return grant;
}

/** The end of a given plan lives in the ledger too; both move together or the plan would outlive its date. */
async function moveEnd(
  tx: Tx,
  grantId: number,
  expiresAt: Date,
  patch: { extendedAt?: Date | null; noticedAt?: Date | null },
) {
  const [grant] = await tx
    .update(featureGrants)
    .set({ expiresAt, ...patch })
    .where(eq(featureGrants.id, grantId))
    .returning();
  if (grant?.subscriptionId) {
    await tx
      .update(subscriptions)
      .set({ currentPeriodEnd: expiresAt, updatedAt: new Date() })
      .where(and(eq(subscriptions.id, grant.subscriptionId), eq(subscriptions.status, "active")));
  }
  return grant ?? null;
}

async function lockOpenGrant(tx: Tx, userId: number, grantId: number, now: Date): Promise<FeatureGrant | null> {
  // The user first, as every gift does: the other order could deadlock with one being opened.
  await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");
  const [grant] = await tx
    .select()
    .from(featureGrants)
    .where(and(eq(featureGrants.id, grantId), eq(featureGrants.userId, userId), openAt(now)))
    .for("update");
  return grant ?? null;
}

export const promoRepository = {
  async findCode(code: string): Promise<PromoCode | null> {
    const rows = await getDb().select().from(promoCodes).where(eq(promoCodes.code, code)).limit(1);
    return rows[0] ?? null;
  },

  async findGrantByCode(userId: number, code: string): Promise<FeatureGrant | null> {
    const rows = await getDb()
      .select()
      .from(featureGrants)
      .where(and(eq(featureGrants.userId, userId), eq(featureGrants.promoCode, code)))
      .limit(1);
    return rows[0] ?? null;
  },

  async activate(userId: number, code: string, now: Date): Promise<PromoActivation> {
    return getDb().transaction(async (tx): Promise<PromoActivation> => {
      // The lock makes everyone activating this code take turns, so the counter below is never stale.
      const [promo] = await tx.select().from(promoCodes).where(eq(promoCodes.code, code)).for("update");
      const [mine] = await tx
        .select()
        .from(featureGrants)
        .where(and(eq(featureGrants.userId, userId), eq(featureGrants.promoCode, code)));
      if (mine) return { status: "already", grant: mine };
      const refusal = refusePromoCode(promo ?? null, now);
      if (refusal || !promo) return { status: refusal ?? "unknown" };
      const grant = await openGrant(tx, userId, promo, code, now);
      if (!grant) return { status: "has_plan" };
      await tx
        .update(promoCodes)
        .set({ activations: sql`${promoCodes.activations} + 1` })
        .where(eq(promoCodes.code, code));
      return { status: "granted", grant };
    });
  },

  async listOpenGrants(userId: number, now: Date): Promise<FeatureGrant[]> {
    return getDb()
      .select()
      .from(featureGrants)
      .where(and(eq(featureGrants.userId, userId), openAt(now)))
      .orderBy(asc(featureGrants.expiresAt));
  },

  async findEndingBetween(from: Date, to: Date): Promise<FeatureGrant[]> {
    return getDb()
      .select()
      .from(featureGrants)
      .where(and(gt(featureGrants.expiresAt, from), lte(featureGrants.expiresAt, to), isNull(featureGrants.noticedAt)))
      .orderBy(asc(featureGrants.id));
  },

  async extend(grantId: number, expiresAt: Date, now: Date): Promise<void> {
    await getDb().transaction((tx) => moveEnd(tx, grantId, expiresAt, { extendedAt: now }));
  },

  async markNoticed(grantId: number, now: Date): Promise<void> {
    await getDb().update(featureGrants).set({ noticedAt: now }).where(eq(featureGrants.id, grantId));
  },

  // ── Admin panel ──

  /** Open grants of a page of users in one read. */
  async listOpenGrantsOf(userIds: number[], now: Date): Promise<FeatureGrant[]> {
    if (userIds.length === 0) return [];
    return getDb()
      .select()
      .from(featureGrants)
      .where(and(inArray(featureGrants.userId, userIds), openAt(now)))
      .orderBy(asc(featureGrants.expiresAt));
  },

  async listCodes(now: Date): Promise<PromoCodeSummary[]> {
    const db = getDb();
    const longAgo = addDays(now, -AFTER_END_DAYS);
    const endedLongAgo = lte(featureGrants.expiresAt, longAgo);
    const stats = db
      .select({
        code: featureGrants.promoCode,
        endedLongAgo: sql<number>`count(*) filter (where ${endedLongAgo})::int`.as("ended_long_ago"),
        stillStudying:
          sql<number>`count(*) filter (where ${endedLongAgo} and ${userMomentum.lastSeenAt} >= ${featureGrants.expiresAt} + make_interval(days => ${AFTER_END_DAYS}::int))::int`.as(
            "still_studying",
          ),
        bought: sql<number>`count(*) filter (where exists (${db
          .select({ one: sql`1` })
          .from(subscriptions)
          .where(
            and(
              eq(subscriptions.userId, featureGrants.userId),
              gte(subscriptions.createdAt, featureGrants.grantedAt),
              notInArray(subscriptions.provider, [...UNBILLED_PROVIDERS]),
            ),
          )}))::int`.as("bought"),
      })
      .from(featureGrants)
      .leftJoin(userMomentum, eq(userMomentum.userId, featureGrants.userId))
      .groupBy(featureGrants.promoCode)
      .as("stats");
    const rows = await db
      .select()
      .from(promoCodes)
      .leftJoin(stats, eq(stats.code, promoCodes.code))
      .orderBy(desc(promoCodes.createdAt));
    return rows.map(({ promo_codes: code, stats: counted }) => ({
      ...code,
      endedLongAgo: counted?.endedLongAgo ?? 0,
      stillStudying: counted?.stillStudying ?? 0,
      bought: counted?.bought ?? 0,
    }));
  },

  /** Null when the code is taken. */
  async createCode(input: PromoCodeInput): Promise<PromoCode | null> {
    const rows = await getDb().insert(promoCodes).values(input).onConflictDoNothing().returning();
    return rows[0] ?? null;
  },

  async setCodeActive(code: string, isActive: boolean): Promise<boolean> {
    const rows = await getDb()
      .update(promoCodes)
      .set({ isActive })
      .where(eq(promoCodes.code, code))
      .returning({ code: promoCodes.code });
    return rows.length > 0;
  },

  /** Null when a plan is given to someone who must keep the one they have. */
  async grantByHand(userId: number, terms: GrantTerms, now: Date): Promise<FeatureGrant | null> {
    return getDb().transaction((tx) => openGrant(tx, userId, terms, null, now));
  },

  /** Adds days to an open grant that has an end; null when there is none such. Its ending is announced anew. */
  async prolongGrant(userId: number, grantId: number, days: number, now: Date): Promise<FeatureGrant | null> {
    return getDb().transaction(async (tx) => {
      const grant = await lockOpenGrant(tx, userId, grantId, now);
      return grant?.expiresAt ? moveEnd(tx, grantId, addDays(grant.expiresAt, days), { noticedAt: null }) : null;
    });
  },

  /** Closes an open grant now; false when there was none. A given plan falls back to Free at once. */
  async endGrant(userId: number, grantId: number, now: Date): Promise<boolean> {
    return getDb().transaction(async (tx) => {
      const grant = await lockOpenGrant(tx, userId, grantId, now);
      if (!grant) return false;
      await moveEnd(tx, grantId, now, {});
      if (grant.subscriptionId) {
        await tx
          .update(subscriptions)
          .set({ status: "expired", updatedAt: now })
          .where(eq(subscriptions.id, grant.subscriptionId));
        await tx.update(users).set({ subscriptionPlan: "free" }).where(eq(users.id, userId));
      }
      return true;
    });
  },
} satisfies PromoRepository & Record<string, unknown>;
