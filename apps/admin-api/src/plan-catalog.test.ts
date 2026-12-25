/**
 * Drift guards between the three places that describe plans and features:
 * the core entitlements module, the admin contracts, and the seed catalog.
 * Each pair cannot import the other at runtime (browser bundle vs server
 * core), so these tests are the lockstep.
 */
import {
  EXTENSION_DEFAULT_DAILY,
  featureKeySchema,
  giftPlanSchema,
  grantableFeatureSchema,
  rateLimitPlanSchema,
} from "@polyglot/admin-contracts";
import { EXTENSION_GRANT_DAILY, FREE_FALLBACK, GIFT_PLANS, GRANTABLE_FEATURES, PLAN_FEATURES } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { DEFAULT_PLAN_CATALOG } from "./plan-catalog.js";

describe("plan catalog drift guards", () => {
  it("contracts featureKeySchema lists exactly the feature keys a plan can grant", () => {
    // A key present in core but missing here would be impossible to grant from
    // the admin panel; a key present here but not in core would grant nothing.
    expect([...featureKeySchema.options].sort()).toEqual([...PLAN_FEATURES].sort());
  });

  it("a promo code can open exactly the features core lists for it", () => {
    expect([...grantableFeatureSchema.options].sort()).toEqual([...GRANTABLE_FEATURES].sort());
  });

  it("the plans that can be given are the ones core knows how to give", () => {
    expect(giftPlanSchema.options).toEqual([...GIFT_PLANS]);
  });

  it("the panel offers the number core falls back to for the extension", () => {
    expect(EXTENSION_DEFAULT_DAILY).toBe(EXTENSION_GRANT_DAILY);
  });

  it("core FREE_FALLBACK mirrors the bootstrapped free plan", () => {
    const free = DEFAULT_PLAN_CATALOG.find((plan) => plan.name === "free");
    expect(free).toBeDefined();
    // A missing plan config resolves to FREE_FALLBACK — if the seeded free plan
    // diverges, users on a half-configured DB silently get different limits.
    expect(FREE_FALLBACK).toEqual({
      translationLimit: free?.translationLimit,
      videoLimit: free?.videoLimit,
      videoWindow: free?.videoWindow,
    });
  });

  it("ships the free tier a reverse trial can expire onto", () => {
    // Pinned deliberately, unlike the other plans' knobs: this is what an
    // expiring trial lands on, and the drift guard above only proves the catalog
    // and the fallback agree — a typo in both would pass it.
    const free = DEFAULT_PLAN_CATALOG.find((plan) => plan.name === "free");
    expect(free?.translationLimit).toBe(30);
    expect(free?.features).toEqual([]);
  });

  it("every catalog entry passes the same contract the admin panel submits with", () => {
    for (const entry of DEFAULT_PLAN_CATALOG) {
      const parsed = rateLimitPlanSchema.safeParse({ ...entry, aiModelId: null });
      expect(parsed.success, `catalog entry ${entry.name} violates rateLimitPlanSchema`).toBe(true);
    }
  });

  it("exactly one catalog plan is the default landing plan for new users", () => {
    expect(DEFAULT_PLAN_CATALOG.filter((plan) => plan.isDefault).map((plan) => plan.name)).toEqual(["free"]);
  });
});
