import {
  addDays,
  type FeatureGrant,
  grantExpiry,
  type PromoActivation,
  type PromoCode,
  type PromoRepository,
  REWARD_PROVIDER,
  refusePromoCode,
  TRIAL_PROVIDER,
} from "@polyglot/core";
import { and, asc, desc, eq, gt, gte, inArray, isNull, lte, notInArray, or, sql } from "drizzle-orm";
import { getDb } from "../connection.js";
import { featureGrants, promoCodes, subscriptions, userMomentum } from "../schema.js";

export type PromoCodeInput = Pick<PromoCode, "code" | "features" | "days" | "maxActivations" | "validUntil">;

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

const openAt = (now: Date) => or(isNull(featureGrants.expiresAt), gt(featureGrants.expiresAt, now));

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
      const [grant] = await tx
        .insert(featureGrants)
        .values({
          userId,
          features: promo.features,
          promoCode: code,
          grantedAt: now,
          expiresAt: grantExpiry(promo.days, now),
        })
        .returning();
      if (!grant) throw new Error("Promo activation returned no row");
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
    await getDb().update(featureGrants).set({ expiresAt, extendedAt: now }).where(eq(featureGrants.id, grantId));
  },

  async markNoticed(grantId: number, now: Date, onSite: boolean): Promise<void> {
    await getDb()
      .update(featureGrants)
      .set({ noticedAt: now, noticeOnSite: onSite })
      .where(eq(featureGrants.id, grantId));
  },

  async findSiteNotice(userId: number, now: Date): Promise<FeatureGrant | null> {
    const rows = await getDb()
      .select()
      .from(featureGrants)
      .where(
        and(eq(featureGrants.userId, userId), eq(featureGrants.noticeOnSite, true), gt(featureGrants.expiresAt, now)),
      )
      .orderBy(asc(featureGrants.expiresAt))
      .limit(1);
    return rows[0] ?? null;
  },

  async dismissSiteNotice(userId: number): Promise<void> {
    await getDb().update(featureGrants).set({ noticeOnSite: false }).where(eq(featureGrants.userId, userId));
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
              notInArray(subscriptions.provider, [TRIAL_PROVIDER, REWARD_PROVIDER]),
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

  async grantByHand(userId: number, features: string[], days: number | null, now: Date): Promise<FeatureGrant> {
    const [grant] = await getDb()
      .insert(featureGrants)
      .values({ userId, features, grantedAt: now, expiresAt: grantExpiry(days, now) })
      .returning();
    if (!grant) throw new Error("Feature grant returned no row");
    return grant;
  },

  /** Closes an open grant now; false when there was none. */
  async endGrant(userId: number, grantId: number, now: Date): Promise<boolean> {
    const rows = await getDb()
      .update(featureGrants)
      .set({ expiresAt: now })
      .where(and(eq(featureGrants.id, grantId), eq(featureGrants.userId, userId), openAt(now)))
      .returning({ id: featureGrants.id });
    return rows.length > 0;
  },
} satisfies PromoRepository & Record<string, unknown>;
