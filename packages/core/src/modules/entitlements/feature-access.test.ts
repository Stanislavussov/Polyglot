import { describe, expect, it, vi } from "vitest";
import type { PlanLimitConfig } from "../../ports/settings.port.js";
import { createFeatureAccess } from "./feature-access.js";
import { isGroupedFeatureId } from "./paid-features.js";

const sold = (features: Iterable<string>) => [...features].filter((key) => !isGroupedFeatureId(key)).sort();

const PLAN_CONFIGS: Record<string, PlanLimitConfig> = {
  free: {
    name: "free",
    label: "Free",
    translationLimit: 10,
    creditCost: 1,
    videoLimit: 0,
    videoWindow: "none",
    mentorDailyLimit: null,
    grammarCheckDailyLimit: null,
    priceUsdCents: null,
    isActive: true,
    isDefault: true,
  },
  plus: {
    name: "plus",
    label: "Plus",
    translationLimit: null,
    creditCost: 1,
    videoLimit: 20,
    videoWindow: "monthly",
    mentorDailyLimit: null,
    grammarCheckDailyLimit: null,
    priceUsdCents: 500,
    isActive: true,
    isDefault: false,
  },
  pro: {
    name: "pro",
    label: "Pro",
    translationLimit: null,
    creditCost: 1,
    videoLimit: null,
    videoWindow: "monthly",
    mentorDailyLimit: null,
    grammarCheckDailyLimit: null,
    priceUsdCents: 1000,
    isActive: true,
    isDefault: false,
  },
};

const PLAN_FEATURES: Record<string, string[]> = {
  free: [],
  plus: ["grammarBreakdown", "etymology", "grammarDetail", "clarification"],
  pro: ["grammarBreakdown", "etymology", "grammarDetail", "clarification", "pronunciation"],
};

function makeAccess(grants: { features: string[] }[] = [], testAccount = false) {
  const getPlanLimit = vi.fn(async (plan: string) => PLAN_CONFIGS[plan] ?? null);
  const findFeaturesForPlan = vi.fn(async (plan: string) => PLAN_FEATURES[plan] ?? []);
  const listOpenGrants = vi.fn(async () => grants);
  const access = createFeatureAccess({
    settings: {
      getPlanLimit,
      getPlanLimits: async () => Object.values(PLAN_CONFIGS),
      getFeatureGroups: async () => ({}),
    },
    planFeatureAccess: { findFeaturesForPlan },
    grants: { listOpenGrants },
    testAccounts: { isTestAccount: async () => testAccount },
  });
  return { access, getPlanLimit, findFeaturesForPlan, listOpenGrants };
}

describe("createFeatureAccess", () => {
  it("denies premium features to free (product) users", async () => {
    const { access } = makeAccess();
    const result = await access.checkFeatureAccess(
      { id: 1, audienceGroup: "product", subscriptionPlan: "free" },
      "etymology",
    );
    expect(result.hasAccess).toBe(false);
    expect(result.reason).toBe("requires_upgrade");
  });

  it("grants premium features to plus (product) users", async () => {
    const { access } = makeAccess();
    const result = await access.checkFeatureAccess(
      { id: 1, audienceGroup: "product", subscriptionPlan: "plus" },
      "etymology",
    );
    expect(result.hasAccess).toBe(true);
  });

  it.each(["admin", "tester"] as const)("grants premium features to %s regardless of plan", async (audienceGroup) => {
    const { access } = makeAccess();
    const result = await access.checkFeatureAccess({ id: 1, audienceGroup, subscriptionPlan: "free" }, "grammarDetail");
    expect(result.hasAccess).toBe(true);
  });

  it("keeps word audio out of Plus and inside Pro", async () => {
    const { access } = makeAccess();
    const plus = await access.checkFeatureAccess(
      { id: 1, audienceGroup: "product", subscriptionPlan: "plus" },
      "pronunciation",
    );
    const pro = await access.checkFeatureAccess(
      { id: 1, audienceGroup: "product", subscriptionPlan: "pro" },
      "pronunciation",
    );
    expect(plus.hasAccess).toBe(false);
    expect(pro.hasAccess).toBe(true);
  });

  it("resolves the whole feature set in one plan lookup, so a card can mark every button at once", async () => {
    const { access, getPlanLimit, findFeaturesForPlan } = makeAccess();

    const features = await access.listFeatures({ id: 1, audienceGroup: "product", subscriptionPlan: "plus" });

    expect(sold(features)).toEqual([...PLAN_FEATURES.plus!].sort());
    expect(getPlanLimit).toHaveBeenCalledTimes(1);
    expect(findFeaturesForPlan).toHaveBeenCalledTimes(1);
  });

  it("adds what was opened for one person to what their plan has", async () => {
    const { access } = makeAccess([{ features: ["etymology"] }, { features: ["pronunciation"] }]);
    const features = await access.listFeatures({ id: 7, audienceGroup: "product", subscriptionPlan: "free" });
    expect(sold(features)).toEqual(["etymology", "pronunciation"]);
  });

  it("never opens a feature kept for internal roles", async () => {
    const { access } = makeAccess([{ features: ["lesson"] }]);
    const features = await access.listFeatures({ id: 7, audienceGroup: "product", subscriptionPlan: "free" });
    expect(features.has("lesson")).toBe(false);
  });

  it("opens to a test account what testers try out, with nothing sold and nothing kept to admins", async () => {
    const { access } = makeAccess([], true);
    const features = await access.listFeatures({ id: 7, audienceGroup: "product", subscriptionPlan: "free" });
    for (const id of ["path", "lesson", "mistakes", "rules"]) expect(features.has(id)).toBe(true);
    expect(features.has("talk")).toBe(false);
    expect(sold(features)).toEqual([]);
    expect((await access.listPlanFeatures("free")).has("path")).toBe(false);
  });

  it("opens the short routes to everyone, the Ascent they walk over still to testers alone", async () => {
    const { access } = makeAccess();
    const features = await access.listFeatures({ id: 7, audienceGroup: "product", subscriptionPlan: "free" });
    expect(["shortRoute", "path"].map((id) => features.has(id))).toEqual([true, false]);
  });

  it("does not count personal access as part of the plan itself", async () => {
    const { access, listOpenGrants } = makeAccess([{ features: ["etymology"] }]);
    expect(sold(await access.listPlanFeatures("free"))).toEqual([]);
    expect(listOpenGrants).not.toHaveBeenCalled();
  });
});
