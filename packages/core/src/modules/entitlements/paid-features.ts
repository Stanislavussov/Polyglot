/**
 * The features a plan sells, by id: what a paid button names itself with, and what the plan table lists.
 * Ships to the browser through `@polyglot/core/paid-features`, so it imports nothing.
 */

/** In the order the plans list them. `video` is an allowance of the plan, the rest are keys of its feature set. */
export const PAID_FEATURE_IDS = [
  "video",
  "clarification",
  "pronunciation",
  "voiceInput",
  "photoTranslate",
  "mentor",
  "etymology",
] as const;

export type PaidFeatureId = (typeof PAID_FEATURE_IDS)[number];

/** "off" = switched off for everyone (e.g. TTS disabled); "locked" = the plan does not include it. */
export type FeatureState = "ok" | "locked" | "off";

export interface FeatureGate {
  shown: boolean;
  /** Wears the gem and says "Paid plan" to a screen reader. */
  gem: boolean;
  /** Pressed, it opens the plans instead of acting. */
  opensPlans: boolean;
}

/** One line per state: a state added in core does not compile until it has its line here. */
export const FEATURE_GATES: Record<FeatureState, FeatureGate> = {
  ok: { shown: true, gem: false, opensPlans: false },
  locked: { shown: true, gem: true, opensPlans: true },
  off: { shown: false, gem: false, opensPlans: false },
};

export function isPaidFeatureId(id: unknown): id is PaidFeatureId {
  return (PAID_FEATURE_IDS as readonly unknown[]).includes(id);
}

export function planIncludes(plan: { video: boolean; features: readonly string[] }, id: PaidFeatureId): boolean {
  return id === "video" ? plan.video : plan.features.includes(id);
}
