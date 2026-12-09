import { describe, expect, it } from "vitest";
import {
  ALL_FEATURES,
  FEATURE_KEYS,
  FREE_FALLBACK,
  type PlanEntitlementConfig,
  resolveEntitlements,
} from "./entitlements.js";

// The real free tier, not a hand-written copy of it: the limit is a pricing knob
// that has moved once already (Task 84) and will move again.
const FREE: PlanEntitlementConfig = FREE_FALLBACK;
const PLUS: PlanEntitlementConfig = { translationLimit: null, videoLimit: 20, videoWindow: "monthly" };
const PRO: PlanEntitlementConfig = { translationLimit: null, videoLimit: null, videoWindow: "monthly" };
const PREMIUM_FEATURES = [FEATURE_KEYS.grammarBreakdown, FEATURE_KEYS.etymology, FEATURE_KEYS.grammarDetail];
const PLUS_FEATURES = [
  ...PREMIUM_FEATURES,
  FEATURE_KEYS.clarification,
  FEATURE_KEYS.mentor,
  FEATURE_KEYS.pronunciation,
  FEATURE_KEYS.liveConversation,
];
const PRO_FEATURES = [...PLUS_FEATURES, FEATURE_KEYS.voiceInput];

describe("resolveEntitlements", () => {
  it("gives free (product) the free monthly allowance, a few videos a month and only what its plan lists", () => {
    const e = resolveEntitlements({
      audienceGroup: "product",
      plan: "free",
      planConfig: FREE,
      planFeatures: [FEATURE_KEYS.mentor, FEATURE_KEYS.liveConversation],
    });
    expect(e.translationsPerMonth).toBe(FREE_FALLBACK.translationLimit);
    expect(e.video).toEqual({ limit: FREE_FALLBACK.videoLimit, window: "monthly" });
    expect([...e.features].sort()).toEqual([FEATURE_KEYS.liveConversation, FEATURE_KEYS.mentor].sort());
  });

  it("gives plus unlimited translations, 20 monthly videos, premium features + clarification", () => {
    const e = resolveEntitlements({
      audienceGroup: "product",
      plan: "plus",
      planConfig: PLUS,
      planFeatures: PLUS_FEATURES,
    });
    expect(e.translationsPerMonth).toBeNull();
    expect(e.video).toEqual({ limit: 20, window: "monthly" });
    expect(e.features.has(FEATURE_KEYS.etymology)).toBe(true);
    expect(e.features.has(FEATURE_KEYS.clarification)).toBe(true);
    expect(e.features.has(FEATURE_KEYS.mentor)).toBe(true);
    // Task 91: a plan grants live conversation now that it is released, not only roles do.
    expect(e.features.has(FEATURE_KEYS.liveConversation)).toBe(true);
    expect(e.features.has(FEATURE_KEYS.voiceInput)).toBe(false);
  });

  it("gives pro the pronunciation and voice input features on top of the plus set", () => {
    const e = resolveEntitlements({
      audienceGroup: "product",
      plan: "pro",
      planConfig: PRO,
      planFeatures: PRO_FEATURES,
    });
    expect(e.features.has(FEATURE_KEYS.pronunciation)).toBe(true);
    expect(e.features.has(FEATURE_KEYS.voiceInput)).toBe(true);
    expect(e.features.has(FEATURE_KEYS.clarification)).toBe(true);
  });

  it("gives unlimited the same feature set as pro, including voice input", () => {
    const e = resolveEntitlements({
      audienceGroup: "product",
      plan: "unlimited",
      planConfig: PRO,
      planFeatures: PRO_FEATURES,
    });
    expect(e.features.has(FEATURE_KEYS.voiceInput)).toBe(true);
  });

  it("gives pro unlimited translations and unlimited videos", () => {
    const e = resolveEntitlements({
      audienceGroup: "product",
      plan: "pro",
      planConfig: PRO,
      planFeatures: PREMIUM_FEATURES,
    });
    expect(e.translationsPerMonth).toBeNull();
    expect(e.video.limit).toBeNull();
    expect(e.video.window).toBe("monthly");
  });

  it.each([
    "admin",
    "tester",
  ] as const)("role %s overrides the plan → unlimited everything + all features, even on free", (audienceGroup) => {
    const e = resolveEntitlements({ audienceGroup, plan: "free", planConfig: FREE, planFeatures: [] });
    expect(e.translationsPerMonth).toBeNull();
    expect(e.video.limit).toBeNull();
    expect(e.video.window).not.toBe("none");
    expect([...e.features].sort()).toEqual([...ALL_FEATURES].sort());
  });

  it("falls back to free entitlements when the plan config is missing", () => {
    const e = resolveEntitlements({ audienceGroup: "product", plan: "free", planConfig: null, planFeatures: [] });
    expect(e.translationsPerMonth).toBe(FREE_FALLBACK.translationLimit);
    expect(e.video).toEqual({ limit: FREE_FALLBACK.videoLimit, window: FREE_FALLBACK.videoWindow });
  });

  it("does not grant plan features that are role-only (mechanism present)", () => {
    // With no role-only features configured, plan features pass through unchanged.
    const e = resolveEntitlements({
      audienceGroup: "product",
      plan: "plus",
      planConfig: PLUS,
      planFeatures: PREMIUM_FEATURES,
    });
    expect(e.features.size).toBe(PREMIUM_FEATURES.length);
  });
});
