import type { VideoWindow } from "../../ports/settings.port.js";
import type { AudienceGroup, SubscriptionPlan } from "../../ports/user.repository.js";
import {
  type FeatureGroups,
  groupOf,
  isRoleGroup,
  isSwitchedOff,
  type PlanPrice,
  planReaches,
} from "./feature-groups.js";
import { ADMIN_GROUP, defaultGroup, GROUPED_FEATURE_IDS, isGroupedFeatureId, TESTER_GROUP } from "./paid-features.js";

/**
 * Entitlements resolver — the single source of truth for "what can this user do".
 *
 * Two axes combine here:
 *  - `subscriptionPlan` (free/plus/pro/unlimited) — what the user paid for
 *  - `audienceGroup` (admin/tester/product) — who the user is internally
 *
 * Precedence: the role override wins first (admin/tester ⇒ everything unlimited +
 * all features), otherwise plan entitlements apply. A feature the admin panel keeps to
 * testers or admins (`FeatureGroups`) is never granted by a plan, and one switched off there is granted to nobody.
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
  photo: "photo",
  run: "run",
  snake: "snake",
  feed: "feed",
  explain: "explain",
  slope: "slope",
  radio: "radio",
  lock: "lock",
  pick: "pick",
  expressions: "expressions",
  /** Real memes that the learner describes in English. */
  memes: "memes",
  videos: "videos",
  articles: "articles",
  /** Lessons on grammar topics (Task 102); `grammar` is the check of a text. */
  rules: "rules",
  grammar: "grammar",
  /** Recorded lessons with a teacher (Task 92). */
  lesson: "lesson",
  /** The learner's own mistakes, from lessons, talks and grammar checks. */
  mistakes: "mistakes",
  /** Live voice conversation with the tutor (Task 90). */
  talk: "talk",
  kids: "kids",
  /** The way to a goal level: the level test, later the goal and the daily session (Task 100). */
  path: "path",
  /** 7, 14 or 30 days over the steps of the Ascent, for whoever does not have the Ascent itself too. */
  shortRoute: "shortRoute",
  /** The browser extension without its paid limits, and nothing outside it: see `extensionAccess`. */
  extension: "extension",
} as const;

export type FeatureKey = (typeof FEATURE_KEYS)[keyof typeof FEATURE_KEYS];

export const ALL_FEATURES: readonly string[] = Object.values(FEATURE_KEYS);

/** Sold one by one, in each plan's own list (`plan_feature_access`). The extension is only ever opened for one person. */
export const PLAN_FEATURES: readonly string[] = ALL_FEATURES.filter(
  (key) => !isGroupedFeatureId(key) && key !== FEATURE_KEYS.extension,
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
  /** Who each feature starts with, as set in the admin panel. */
  groups?: FeatureGroups;
  /** An admin's test account: a learner with the limits of their plan, who also has what testers are trying out. */
  triesOut?: boolean;
  /** Every plan with its price: what "Plus and up" means. */
  plans?: readonly PlanPrice[];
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
  const { groups = {}, plans = [] } = input;
  // Role override beats any plan: admin gets everything, a tester all but what is admin-only.
  if (isUnlimitedRole(input.audienceGroup)) {
    const on = ALL_FEATURES.filter((key) => !isSwitchedOff(groups, key));
    return {
      translationsPerMonth: null,
      video: { limit: null, window: "monthly" },
      features: new Set(
        input.audienceGroup === "admin" ? on : on.filter((key) => groupOf(groups, key) !== ADMIN_GROUP),
      ),
    };
  }

  const config = input.planConfig ?? FREE_FALLBACK;
  const features = new Set([
    ...input.planFeatures.filter((key) => !isRoleGroup(groupOf(groups, key))),
    ...GROUPED_FEATURE_IDS.filter((key) => {
      const group = groups[key] ?? defaultGroup(key);
      return !isRoleGroup(group) && planReaches(plans, input.plan, group);
    }),
    ...(input.triesOut ? ALL_FEATURES.filter((key) => groupOf(groups, key) === TESTER_GROUP) : []),
  ]);

  return {
    translationsPerMonth: config.translationLimit,
    video: { limit: config.videoLimit, window: config.videoWindow },
    features,
  };
}
