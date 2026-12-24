/**
 * Spec — the ids a paid button names itself with.
 * 1. Every id but `video` is a real feature key, and none is reserved for testers: a plan must be able to sell it.
 * 2. A plan includes `video` by its allowance and everything else by its feature set.
 * 3. An unknown id (a newer server, a feature no plan sells) is not a paid feature.
 */
import { describe, expect, it } from "vitest";
import { ALL_FEATURES, ROLE_ONLY_FEATURES } from "./entitlements.js";
import { isPaidFeatureId, PAID_FEATURE_IDS, planIncludes } from "./paid-features.js";

describe("paid features", () => {
  it("names only what a plan can sell", () => {
    for (const id of PAID_FEATURE_IDS.filter((key) => key !== "video")) {
      expect(ALL_FEATURES).toContain(id);
      expect(ROLE_ONLY_FEATURES).not.toContain(id);
    }
  });

  it("reads video from the allowance and the rest from the feature set", () => {
    const plus = { video: true, features: ["etymology"] };
    expect(PAID_FEATURE_IDS.filter((id) => planIncludes(plus, id))).toEqual(["video", "etymology"]);
    expect(planIncludes({ video: false, features: ["video"] }, "video")).toBe(false);
  });

  it("refuses an id it does not know", () => {
    expect(isPaidFeatureId("mentor")).toBe(true);
    expect(isPaidFeatureId("liveTalk")).toBe(false);
    expect(isPaidFeatureId(undefined)).toBe(false);
  });
});
