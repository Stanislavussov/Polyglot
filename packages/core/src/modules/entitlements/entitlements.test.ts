import { describe, expect, it } from "vitest";
import {
  ALL_FEATURES,
  FEATURE_KEYS,
  FREE_FALLBACK,
  type PlanEntitlementConfig,
  resolveEntitlements,
} from "./entitlements.js";
import { withSwitches } from "./feature-groups.js";
import { ADMIN_GROUP, GROUPED_FEATURE_IDS, isGroupedFeatureId, TESTER_GROUP } from "./paid-features.js";

// The real free tier, not a hand-written copy of it: the limit is a pricing knob
// that has moved once already (Task 84) and will move again.
const FREE: PlanEntitlementConfig = FREE_FALLBACK;
const PLUS: PlanEntitlementConfig = { translationLimit: null, videoLimit: 20, videoWindow: "monthly" };
const PRO: PlanEntitlementConfig = { translationLimit: null, videoLimit: null, videoWindow: "monthly" };
const PREMIUM_FEATURES = [FEATURE_KEYS.grammarBreakdown, FEATURE_KEYS.etymology, FEATURE_KEYS.grammarDetail];
const PLUS_FEATURES = [...PREMIUM_FEATURES, FEATURE_KEYS.clarification, FEATURE_KEYS.mentor];
const PRO_FEATURES = [...PLUS_FEATURES, FEATURE_KEYS.pronunciation, FEATURE_KEYS.voiceInput];

describe("resolveEntitlements", () => {
  it("gives free (product) the free monthly allowance, no video, nothing that is sold", () => {
    const e = resolveEntitlements({ audienceGroup: "product", plan: "free", planConfig: FREE, planFeatures: [] });
    expect(e.translationsPerMonth).toBe(FREE_FALLBACK.translationLimit);
    expect(e.video).toEqual({ limit: 0, window: "none" });
    expect([...e.features].filter((key) => !isGroupedFeatureId(key))).toEqual([]);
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
    // Audio and voice input are Pro-only differentiators — a Plus plan must not leak them.
    expect(e.features.has(FEATURE_KEYS.pronunciation)).toBe(false);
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
  ] as const)("role %s overrides the plan → unlimited everything + every feature but the live talk, which is the admin's alone", (audienceGroup) => {
    const e = resolveEntitlements({ audienceGroup, plan: "free", planConfig: FREE, planFeatures: [] });
    expect(e.translationsPerMonth).toBeNull();
    expect(e.video.limit).toBeNull();
    expect(e.video.window).not.toBe("none");
    const expected = ALL_FEATURES.filter((key) => audienceGroup === "admin" || key !== FEATURE_KEYS.talk);
    expect([...e.features].sort()).toEqual([...expected].sort());
  });

  it("falls back to free entitlements when the plan config is missing", () => {
    const e = resolveEntitlements({ audienceGroup: "product", plan: "free", planConfig: null, planFeatures: [] });
    expect(e.translationsPerMonth).toBe(FREE_FALLBACK.translationLimit);
    expect(e.video).toEqual({ limit: 0, window: "none" });
  });

  describe("groups set in the admin panel", () => {
    const plans = [
      { name: "free", priceUsdCents: null },
      { name: "plus", priceUsdCents: 500 },
      { name: "pro", priceUsdCents: 1000 },
      { name: "unlimited", priceUsdCents: null },
    ];
    const has = (feature: string, plan: string, groups: Record<string, string>, planFeatures: string[] = []) =>
      resolveEntitlements({
        audienceGroup: "product",
        plan,
        planConfig: null,
        planFeatures,
        groups,
        plans,
      }).features.has(feature);

    it("gives everybody every game and activity but what is still being tried out", () => {
      const open = GROUPED_FEATURE_IDS.filter((id) => has(id, "free", {}));
      expect(GROUPED_FEATURE_IDS.filter((id) => !open.includes(id))).toEqual([
        "radio",
        "memes",
        "rules",
        "lesson",
        "mistakes",
        "talk",
        "path",
      ]);
    });

    it.each([
      ["free", [true, true, true, true]],
      ["plus", [false, true, true, true]],
      ["pro", [false, false, true, true]],
      // A plan that was deleted: what it sold does not turn free.
      ["gone", [false, false, false, true]],
      [TESTER_GROUP, [false, false, false, false]],
      [ADMIN_GROUP, [false, false, false, false]],
    ])("a game that starts with %s", (group, expected) => {
      expect(plans.map(({ name }) => has("snake", name, { snake: group }))).toEqual(expected);
    });

    it("keeps a sold feature from a plan that lists it, once it is for testers only", () => {
      expect(has("etymology", "plus", {}, ["etymology"])).toBe(true);
      expect(has("etymology", "plus", { etymology: TESTER_GROUP }, ["etymology"])).toBe(false);
    });

    it("shows a tester what is for testers, not what is for admins", () => {
      const tester = (groups: Record<string, string>) =>
        resolveEntitlements({ audienceGroup: "tester", plan: "free", planConfig: null, planFeatures: [], groups });
      expect(tester({ snake: TESTER_GROUP, talk: TESTER_GROUP }).features.has("snake")).toBe(true);
      expect(tester({ talk: TESTER_GROUP }).features.has("talk")).toBe(true);
      expect(tester({ snake: ADMIN_GROUP }).features.has("snake")).toBe(false);
    });

    it("gives what is switched off to nobody: not to a plan, not to who had it opened, not to an admin", () => {
      const groups = withSwitches({ snake: "plus" }, { snake: false, etymology: false, feed: true });
      expect(has("snake", "unlimited", groups)).toBe(false);
      expect(has("etymology", "pro", groups, ["etymology"])).toBe(false);
      expect(has("feed", "free", groups)).toBe(true);
      for (const audienceGroup of ["admin", "tester"] as const) {
        const { features } = resolveEntitlements({
          audienceGroup,
          plan: "pro",
          planConfig: null,
          planFeatures: ["etymology"],
          groups,
        });
        expect(["snake", "etymology", "feed"].filter((key) => features.has(key))).toEqual(["feed"]);
      }
    });

    it("brings a feature back to where it was", () => {
      expect(withSwitches({ snake: "plus" }, { snake: true })).toEqual({ snake: "plus" });
    });
  });
});
