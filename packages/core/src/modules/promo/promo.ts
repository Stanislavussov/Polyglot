/**
 * Features opened for one person: by a promo code or by hand in the admin panel.
 *
 * Access is only ever added (plan features + grants), belongs to the account, and closes by
 * itself. Its ending is deliberately quiet: one message a few days before, only to someone who
 * used what was opened, and nothing after. Nothing here renders text or touches a channel.
 */
import {
  type FeatureGrant,
  GIFT_PLANS,
  type GiftPlan,
  type PromoCode,
  type PromoRefusal,
} from "../../ports/promo.repository.js";
import type { Subscription } from "../../ports/subscription.repository.js";
import type { SubscriptionPlan } from "../../ports/user.repository.js";
import { FEATURE_KEYS, type FeatureKey } from "../entitlements/entitlements.js";
import { addDays, isTrial, UNBILLED_PROVIDERS } from "../subscriptions/trial.js";

/** What a code can open: the extension alone, and the plan features that still have a button, as screens list them. */
export const GRANTABLE_FEATURES = [
  FEATURE_KEYS.extension,
  FEATURE_KEYS.etymology,
  FEATURE_KEYS.clarification,
  FEATURE_KEYS.pronunciation,
  FEATURE_KEYS.voiceInput,
  FEATURE_KEYS.photoTranslate,
  FEATURE_KEYS.mentor,
] as const satisfies readonly FeatureKey[];

/** Words saved in the last month that earn the one extension. */
export const GRANT_EXTENSION_WORDS = 30;
export const GRANT_EXTENSION_DAYS = 14;
/** The sweep runs once a day, so a person hears about it three to four days before the end. */
export const GRANT_NOTICE_DAYS = 4;
/** Usage and study are judged over this window; `product_events` keeps no more. */
export const GRANT_ACTIVITY_DAYS = 30;
/** A gift shorter than this ends without a word: announcing it would talk more about the end than the gift. */
const SHORTEST_ANNOUNCED_DAYS = 14;

const CODE_PATTERN = /^[A-Z0-9-]{4,30}$/;

/** People retype codes from a picture or a voice: case and stray spaces must not matter. Null when it cannot be one. */
export function normalizePromoCode(raw: string): string | null {
  const code = raw.replace(/\s+/g, "").toUpperCase();
  return CODE_PATTERN.test(code) ? code : null;
}

/** Why nobody can activate this code now, or null when it still works. A switched-off code looks unknown. */
export function refusePromoCode(code: PromoCode | null, now: Date): PromoRefusal | null {
  if (!code?.isActive) return "unknown";
  if (code.validUntil && code.validUntil.getTime() <= now.getTime()) return "expired";
  if (code.maxActivations !== null && code.activations >= code.maxActivations) return "used_up";
  return null;
}

export function grantExpiry(days: number | null, now: Date): Date | null {
  return days === null ? null : addDays(now, days);
}

const planRank = (plan: string): number => (GIFT_PLANS as readonly string[]).indexOf(plan);

/**
 * From when the days of a given plan count, or null when the person must keep what they have: a paid
 * subscription, a plan set by hand without an end, or a better gift. Days of the same plan that are still
 * running, and of the free first week, are added rather than lost; a better plan starts at once.
 */
export function planGiftStart(
  current: { plan: SubscriptionPlan; active: Pick<Subscription, "plan" | "provider" | "currentPeriodEnd"> | null },
  gift: GiftPlan,
  now: Date,
): Date | null {
  const { plan, active } = current;
  if (!active) return plan === "free" ? now : null;
  if (!UNBILLED_PROVIDERS.includes(active.provider)) return null;
  // Over, but the nightly sweep has not closed it yet.
  if (active.currentPeriodEnd.getTime() <= now.getTime()) return now;
  if (isTrial(active) || active.plan === gift) return active.currentPeriodEnd;
  return planRank(active.plan) < planRank(gift) ? now : null;
}

/**
 * What the person really loses when this grant ends: not what their plan has, nor what another
 * grant keeps open for longer.
 */
export function closingFeatures(
  grant: FeatureGrant,
  planFeatures: ReadonlySet<string>,
  openGrants: readonly FeatureGrant[],
): string[] {
  const outlives = (other: FeatureGrant) =>
    other.id !== grant.id &&
    grant.expiresAt !== null &&
    (other.expiresAt === null || other.expiresAt.getTime() > grant.expiresAt.getTime());
  const kept = new Set(openGrants.filter(outlives).flatMap((other) => other.features));
  return grant.features.filter((feature) => !planFeatures.has(feature) && !kept.has(feature));
}

export type GrantAction = { kind: "extend"; expiresAt: Date } | { kind: "notice" } | { kind: "skip" };

export interface GrantActionInput {
  grant: Pick<FeatureGrant, "grantedAt" | "expiresAt" | "extendedAt" | "noticedAt">;
  now: Date;
  /** From {@link closingFeatures}. */
  closing: readonly string[];
  /** Times the closing features were used in the last {@link GRANT_ACTIVITY_DAYS} days. */
  uses: number;
  /** Words saved over the same days. */
  wordsSaved: number;
}

/** What a grant that is running out is owed today. Someone who never used it is owed nothing: it just closes. */
export function decideGrantAction({ grant, now, closing, uses, wordsSaved }: GrantActionInput): GrantAction {
  const { expiresAt, grantedAt } = grant;
  if (!expiresAt || grant.noticedAt || expiresAt.getTime() <= now.getTime()) return { kind: "skip" };
  if (expiresAt.getTime() > addDays(now, GRANT_NOTICE_DAYS).getTime()) return { kind: "skip" };
  if (expiresAt.getTime() < addDays(grantedAt, SHORTEST_ANNOUNCED_DAYS).getTime()) return { kind: "skip" };
  if (closing.length === 0 || uses === 0) return { kind: "skip" };
  if (!grant.extendedAt && wordsSaved >= GRANT_EXTENSION_WORDS) {
    return { kind: "extend", expiresAt: addDays(expiresAt, GRANT_EXTENSION_DAYS) };
  }
  return { kind: "notice" };
}
