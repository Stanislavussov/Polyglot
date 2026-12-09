/**
 * Drift guards between the three places that describe plans and features:
 * the core entitlements module, the admin contracts, and the seed catalog.
 * Each pair cannot import the other at runtime (browser bundle vs server
 * core), so these tests are the lockstep.
 */
import { featureKeySchema, rateLimitPlanSchema } from "@polyglot/admin-contracts";
import { ALL_FEATURES, FREE_FALLBACK, ROLE_ONLY_FEATURES } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { DEFAULT_PLAN_CATALOG } from "./plan-catalog.js";

describe("plan catalog drift guards", () => {
  it("contracts featureKeySchema lists exactly the feature keys a plan can grant", () => {
    // A key present in core but missing here would be impossible to grant from
    // the admin panel; a key present here but not in core would grant nothing.
    // Role-only keys are left out on purpose: a plan never unlocks them.
    const grantable = ALL_FEATURES.filter((key) => !ROLE_ONLY_FEATURES.includes(key));
    expect([...featureKeySchema.options].sort()).toEqual([...grantable].sort());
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
    // and the fallback agree — a typo in both would pass it. Task 91: the loop
    // (translate → save → review) is generous, every paid feature has a taste.
    const free = DEFAULT_PLAN_CATALOG.find((plan) => plan.name === "free");
    expect(free).toMatchObject({
      translationLimit: 300,
      aiCreditsPerDay: 30,
      mentorDailyLimit: 3,
      videoLimit: 3,
      videoWindow: "monthly",
    });
    expect(free?.features).toEqual(["mentor", "liveConversation"]);
  });

  it("sells understanding in Plus and speaking in Pro", () => {
    const features = (name: string) => DEFAULT_PLAN_CATALOG.find((plan) => plan.name === name)?.features ?? [];
    // Word audio is part of understanding a word, so a paying Plus learner hears it.
    expect(features("plus")).toEqual(expect.arrayContaining(["pronunciation", "mentor", "liveConversation"]));
    expect(features("plus")).not.toContain("voiceInput");
    expect(features("pro")).toEqual(expect.arrayContaining([...features("plus"), "voiceInput"]));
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
