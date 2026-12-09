import { describe, expect, it } from "vitest";
import type { PlanLimitConfig } from "../../ports/settings.port.js";
import { limitCopyKeys, limitResetAt, resolveLimitOffer } from "./limit-offer.js";

const base: PlanLimitConfig = {
  name: "free",
  label: "Free",
  translationLimit: 300,
  creditCost: 1,
  videoLimit: 3,
  videoWindow: "monthly",
  mentorDailyLimit: 3,
  grammarCheckDailyLimit: 5,
  aiCreditsPerDay: 30,
  priceUsdCents: null,
  isActive: true,
  isDefault: true,
};
const catalog: PlanLimitConfig[] = [
  base,
  {
    ...base,
    name: "plus",
    label: "Plus",
    translationLimit: null,
    videoLimit: 20,
    mentorDailyLimit: 30,
    grammarCheckDailyLimit: 50,
    aiCreditsPerDay: null,
    priceUsdCents: 500,
    isDefault: false,
  },
  {
    ...base,
    name: "pro",
    label: "Pro",
    translationLimit: null,
    videoLimit: null,
    mentorDailyLimit: null,
    grammarCheckDailyLimit: null,
    aiCreditsPerDay: null,
    priceUsdCents: 1000,
    isDefault: false,
  },
];
const talkMinutes = { free: 3, plus: 60, pro: 300 };
const bought = { provider: "stars" };

describe("resolveLimitOffer", () => {
  // @business a learner who has not paid meets the plans the moment a limit stops them
  it("offers the plans to a free learner when a bigger plan lifts the limit", () => {
    expect(resolveLimitOffer({ kind: "mentor", plan: "free", active: null, catalog })).toBe("upgrade");
    expect(resolveLimitOffer({ kind: "talkOnce", plan: "free", active: null, catalog, talkMinutes })).toBe("upgrade");
  });

  // @business a paying learner is thanked first; the bigger plan is only mentioned
  it("is gentle with a paying learner when a bigger plan still lifts the limit", () => {
    expect(resolveLimitOffer({ kind: "mentor", plan: "plus", active: bought, catalog })).toBe("gentle");
    expect(resolveLimitOffer({ kind: "grammarCheck", plan: "plus", active: bought, catalog })).toBe("gentle");
  });

  it("treats a period earned on the goal ladder like a paid one", () => {
    expect(resolveLimitOffer({ kind: "video", plan: "plus", active: { provider: "reward" }, catalog })).toBe("gentle");
  });

  // @business nothing is sold to someone already on the top of the ladder
  it("sells nothing when no plan the learner can buy gives more", () => {
    expect(resolveLimitOffer({ kind: "talkMonth", plan: "pro", active: bought, catalog, talkMinutes })).toBe("rest");
  });

  it("never sells past the safety ceiling, which is the same on every plan", () => {
    expect(resolveLimitOffer({ kind: "dailyCeiling", plan: "free", active: null, catalog })).toBe("rest");
  });

  it("offers the plans to a trial learner whose trial pool ran out, since buying the tier lifts it", () => {
    expect(
      resolveLimitOffer({
        kind: "talkTrial",
        plan: "pro",
        active: { provider: "trial" },
        catalog,
        talkMinutes,
        reached: 30,
      }),
    ).toBe("upgrade");
  });

  it("sells nothing to a free learner when no plan is on sale", () => {
    const closed = catalog.map((plan) => ({ ...plan, priceUsdCents: null }));
    expect(resolveLimitOffer({ kind: "mentor", plan: "free", active: null, catalog: closed })).toBe("rest");
  });

  it("reads a not-yet-backfilled credit budget as the plan's monthly translations", () => {
    const legacy = catalog.map((plan) =>
      plan.name === "free" ? { ...plan, translationLimit: 30, aiCreditsPerDay: -1 } : plan,
    );
    expect(resolveLimitOffer({ kind: "aiCredits", plan: "free", active: null, catalog: legacy })).toBe("upgrade");
  });
});

describe("limitCopyKeys", () => {
  it("pairs the limit's own sentence with the tone's", () => {
    expect(limitCopyKeys("mentor", "gentle")).toEqual({
      fact: "web.limit.fact.mentor",
      tail: "web.limit.tail.gentle",
    });
  });

  it("never asks to wait for a pool that does not come back", () => {
    expect(limitCopyKeys("talkOnce", "upgrade").tail).toBe("web.limit.tail.upgradeOnce");
    expect(limitCopyKeys("talkMonth", "upgrade").tail).toBe("web.limit.tail.upgrade");
    // A rolling day names no reset time, yet it refills: waiting is still an option.
    expect(limitCopyKeys("mentor", "upgrade").tail).toBe("web.limit.tail.upgrade");
  });
});

describe("limitResetAt", () => {
  const now = new Date("2026-12-09T11:00:00Z");

  it("names the moment a calendar-month pool comes back", () => {
    expect(limitResetAt("translations", now)).toEqual(new Date("2027-01-01T00:00:00Z"));
    expect(limitResetAt("talkMonth", now)).toEqual(new Date("2027-01-01T00:00:00Z"));
  });

  it("names no single moment for a rolling day, where each use comes back on its own", () => {
    for (const kind of ["aiCredits", "mentor", "grammarCheck", "dailyCeiling"] as const) {
      expect(limitResetAt(kind, now)).toBeNull();
    }
  });

  it("names none for a pool that never comes back", () => {
    expect(limitResetAt("talkOnce", now)).toBeNull();
    expect(limitResetAt("talkTrial", now)).toBeNull();
  });
});
