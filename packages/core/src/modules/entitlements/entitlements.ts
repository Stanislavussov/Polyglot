import type { VideoWindow } from "../../ports/settings.port.js";
import type { AudienceGroup, SubscriptionPlan } from "../../ports/user.repository.js";

/**
 * Entitlements resolver — the single source of truth for "what can this user do".
 *
 * Two axes combine here:
 *  - `subscriptionPlan` (free/plus/pro/unlimited) — what the user paid for
 *  - `audienceGroup` (admin/tester/product) — who the user is internally
 *
 * Precedence: the role override wins first (admin/tester ⇒ everything unlimited +
 * all features), otherwise plan entitlements apply. A small `ROLE_ONLY_FEATURES`
 * set is never granted by a plan (reserved for internal/beta features).
 */

export const FEATURE_KEYS = {
  grammarBreakdown: "grammarBreakdown",
  etymology: "etymology",
  grammarDetail: "grammarDetail",
  /** "Clarify translation" and "Other meaning" — one key, both re-run the pipeline. */
  clarification: "clarification",
  /** Spoken word (TTS) — `tr:say:*`. */
  pronunciation: "pronunciation",
  /** Voice message translation (STT). */
  voiceInput: "voiceInput",
  /** A photo of any text, translated on the photo itself (website). */
  photoTranslate: "photoTranslate",
  /** AI language mentor chat (`/mentor` + reply-thread continuations). */
  mentor: "mentor",
  /** Recorded lessons with a teacher (Task 92) and the learner's own mistakes. */
  liveConversation: "liveConversation",
  /** Live voice conversation with the tutor (Task 90). */
  liveTalk: "liveTalk",
  /** The browser extension without its paid limits, and nothing outside it: see `extensionAccess`. */
  extension: "extension",
} as const;

export type FeatureKey = (typeof FEATURE_KEYS)[keyof typeof FEATURE_KEYS];

export const ALL_FEATURES: readonly string[] = Object.values(FEATURE_KEYS);

/**
 * Features only the admin gets. The live talk with the tutor is put aside until its turn-taking
 * is good enough; showing it to testers again means emptying this list.
 */
const ADMIN_ONLY_FEATURES: readonly string[] = [FEATURE_KEYS.liveTalk];

/**
 * Features only internal roles (admin/tester) ever get — never unlocked by a plan. They are
 * tested in production by testers first; releasing one means removing it here and granting it
 * to plans.
 */
export const ROLE_ONLY_FEATURES: readonly string[] = [FEATURE_KEYS.liveConversation, FEATURE_KEYS.liveTalk];

/** What a plan can sell: the extension is only ever opened for one person, by a code or by hand. */
export const PLAN_FEATURES: readonly string[] = ALL_FEATURES.filter(
  (key) => !ROLE_ONLY_FEATURES.includes(key) && key !== FEATURE_KEYS.extension,
);

/** Audience groups that bypass every plan limit. */
const UNLIMITED_ROLES: readonly AudienceGroup[] = ["admin", "tester"];

export interface PlanEntitlementConfig {
  translationLimit: number | null;
  videoLimit: number | null;
  videoWindow: VideoWindow;
}

export interface Entitlements {
  /** Max top-level translations per calendar month (UTC). null = unlimited. */
  translationsPerMonth: number | null;
  video: { limit: number | null; window: VideoWindow };
  features: Set<string>;
}

export interface ResolveEntitlementsInput {
  audienceGroup: AudienceGroup;
  plan: SubscriptionPlan;
  /** Plan limits from the DB (null when the plan is unknown → treated as free). */
  planConfig: PlanEntitlementConfig | null;
  /** Feature keys the plan unlocks (from plan_feature_access). */
  planFeatures: string[];
}

/**
 * Conservative fallback when a plan config is missing — treat the user as free.
 * Must mirror the bootstrapped `free` plan (Task 79, limits revised in Task 84):
 * a free account gets a bounded monthly translation allowance and no video at
 * all, so a missing config can never accidentally hand out the expensive path.
 * Exported solely so the drift test in apps/admin-api can hold it against the
 * seed's plan catalog.
 */
export const FREE_FALLBACK: PlanEntitlementConfig = {
  translationLimit: 30,
  videoLimit: 0,
  videoWindow: "none",
};

export function isUnlimitedRole(audienceGroup: AudienceGroup): boolean {
  return UNLIMITED_ROLES.includes(audienceGroup);
}

export function resolveEntitlements(input: ResolveEntitlementsInput): Entitlements {
  // Role override beats any plan: admin gets everything, a tester all but what is admin-only.
  if (isUnlimitedRole(input.audienceGroup)) {
    return {
      translationsPerMonth: null,
      video: { limit: null, window: "monthly" },
      features: new Set(
        input.audienceGroup === "admin"
          ? ALL_FEATURES
          : ALL_FEATURES.filter((key) => !ADMIN_ONLY_FEATURES.includes(key)),
      ),
    };
  }

  const config = input.planConfig ?? FREE_FALLBACK;
  const features = new Set(input.planFeatures.filter((key) => !ROLE_ONLY_FEATURES.includes(key)));

  return {
    translationsPerMonth: config.translationLimit,
    video: { limit: config.videoLimit, window: config.videoWindow },
    features,
  };
}
