import { describe, expect, it, vi } from "vitest";
import type { PlanLimitConfig, SettingsPort } from "../../ports/settings.port.js";
import {
  AI_CALL_WEIGHTS,
  buildQuotaPorts,
  checkAiQuota,
  checkGrammarCheckDailyQuota,
  checkMentorDailyQuota,
  checkTranslationQuota,
  recordAiUsage,
  resolvePlanLimit,
} from "./quota.js";

const free: PlanLimitConfig = {
  name: "free",
  label: "Free",
  translationLimit: 50,
  creditCost: 1,
  videoLimit: 3,
  videoWindow: "lifetime",
  mentorDailyLimit: null,
  grammarCheckDailyLimit: null,
  priceUsdCents: null,
  isActive: true,
  isDefault: true,
};
const pro: PlanLimitConfig = { ...free, name: "pro", label: "Pro", translationLimit: 1500, isDefault: false };

function settingsWith(getPlanLimit: unknown, getPlanLimits: unknown): SettingsPort {
  return { getPlanLimit, getPlanLimits } as unknown as SettingsPort;
}

describe("resolvePlanLimit", () => {
  it("returns the plan config directly when the settings source knows it", async () => {
    const settings = settingsWith(vi.fn().mockResolvedValue(pro), vi.fn());

    const result = await resolvePlanLimit(settings, "pro");

    expect(result).toEqual(pro);
    expect(settings.getPlanLimits).not.toHaveBeenCalled();
  });

  it("falls back to the default plan when the plan name is unknown", async () => {
    const settings = settingsWith(vi.fn().mockResolvedValue(null), vi.fn().mockResolvedValue([pro, free]));

    const result = await resolvePlanLimit(settings, "mystery-tier");

    expect(result).toEqual(free); // free is isDefault
  });

  it("falls back to the first plan when none is marked default", async () => {
    const noDefault = { ...free, isDefault: false };
    const settings = settingsWith(vi.fn().mockResolvedValue(null), vi.fn().mockResolvedValue([noDefault, pro]));

    const result = await resolvePlanLimit(settings, "mystery-tier");

    expect(result).toEqual(noDefault);
  });

  it("throws when the settings source has no plans at all", async () => {
    const settings = settingsWith(vi.fn().mockResolvedValue(null), vi.fn().mockResolvedValue([]));

    await expect(resolvePlanLimit(settings, "free")).rejects.toThrow(/no plan limits configured/i);
  });
});

const MOSCOW_MIDNIGHT = new Date("2026-12-24T21:00:00Z");
const users = { getSettings: vi.fn().mockResolvedValue({ timezone: "Europe/Moscow" }) };

describe("quota decisions", () => {
  function ports(used: number, plan: PlanLimitConfig | null) {
    const settings = settingsWith(vi.fn().mockResolvedValue(plan), vi.fn().mockResolvedValue([free]));
    return {
      settings,
      users,
      translationRequests: {
        getUserCreditsInWindow: vi.fn().mockResolvedValue(used),
        logTranslationRequest: vi.fn().mockResolvedValue(1),
        countRequestsInWindow: vi.fn().mockResolvedValue(0),
      },
    };
  }
  const learner = { id: 7, audienceGroup: "product" as const, subscriptionPlan: "free" as const };

  it("allows a translation under the monthly allowance", async () => {
    expect(await checkTranslationQuota(ports(49, free), learner)).toEqual({ ok: true, creditCost: 1 });
  });

  it("refuses the translation that would pass the monthly allowance, as a plan refusal", async () => {
    const decision = await checkTranslationQuota(ports(50, free), learner);
    expect(decision).toMatchObject({ ok: false, reason: "plan" });
  });

  it("still applies the daily ceiling to an unlimited plan", async () => {
    const unlimited = { ...free, translationLimit: null, dailyCreditCeiling: 5 };
    const decision = await checkTranslationQuota(ports(5, unlimited), learner);
    expect(decision).toMatchObject({ ok: false, reason: "daily_ceiling", ceiling: 5 });
  });

  it("charges an AI call its weight times the plan's credit cost", async () => {
    const decision = await checkAiQuota(ports(0, { ...free, creditCost: 2 }), learner, "video");
    expect(decision).toEqual({ ok: true, creditCost: 2 * AI_CALL_WEIGHTS.video });
  });

  it("lets an internal role past the plan limit but not the ceiling", async () => {
    const tester = { ...learner, audienceGroup: "tester" as const };
    expect(await checkAiQuota(ports(50, free), tester, "translate")).toMatchObject({ ok: true });
    expect(await checkAiQuota(ports(10_000, free), tester, "translate")).toMatchObject({ reason: "daily_ceiling" });
  });

  it("counts the learner's calendar day and names its end", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-25T17:00:00Z"), toFake: ["Date"] });
    try {
      const p = ports(10_000, free);
      expect(await checkAiQuota(p, learner, "translate")).toMatchObject({ resetAt: new Date("2026-12-25T21:00:00Z") });
      expect(p.translationRequests.getUserCreditsInWindow).toHaveBeenCalledWith(7, MOSCOW_MIDNIGHT);
    } finally {
      vi.useRealTimers();
    }
  });

  it("bills the ledger with the call-type tag", async () => {
    const p = ports(0, free);
    await recordAiUsage(p, 7, "mentor", 2, "en", ["de"]);
    expect(p.translationRequests.logTranslationRequest).toHaveBeenCalledWith(7, "[mentor]", "en", ["de"], 2);
  });
});

describe("checkMentorDailyQuota", () => {
  const plus: PlanLimitConfig = { ...free, name: "plus", label: "Plus", mentorDailyLimit: 30, isDefault: false };
  const user = { id: 3, audienceGroup: "product" as const, subscriptionPlan: "plus" as const };

  function ports(turnsToday: number, plan: PlanLimitConfig) {
    const countRequestsInWindow = vi.fn().mockResolvedValue(turnsToday);
    return {
      countRequestsInWindow,
      ports: {
        settings: settingsWith(vi.fn().mockResolvedValue(plan), vi.fn()),
        users,
        translationRequests: { countRequestsInWindow, getUserCreditsInWindow: vi.fn(), logTranslationRequest: vi.fn() },
      },
    };
  }

  it("allows a turn under the plan's daily cap, counting only mentor rows", async () => {
    const { ports: p, countRequestsInWindow } = ports(29, plus);
    expect(await checkMentorDailyQuota(p, user)).toEqual({ ok: true });
    expect(countRequestsInWindow).toHaveBeenCalledWith(3, "[mentor]", expect.any(Date));
  });

  it("refuses the turn once the cap is used, naming the cap", async () => {
    expect(await checkMentorDailyQuota(ports(30, plus).ports, user)).toEqual({ ok: false, limit: 30 });
  });

  it("gives a mentor opened personally on a plan without one the smallest allowance on sale", async () => {
    const noMentor: PlanLimitConfig = { ...free, mentorDailyLimit: 0 };
    const withCatalog = (turns: number) => {
      const { ports: p } = ports(turns, noMentor);
      return {
        ...p,
        settings: settingsWith(p.settings.getPlanLimit, vi.fn().mockResolvedValue([noMentor, plus, pro])),
      };
    };
    const onFree = { ...user, subscriptionPlan: "free" as const };
    expect(await checkMentorDailyQuota(withCatalog(29), onFree)).toEqual({ ok: true });
    expect(await checkMentorDailyQuota(withCatalog(30), onFree)).toEqual({ ok: false, limit: 30 });
  });

  it("never caps a plan without a mentor limit, nor an internal role", async () => {
    expect(await checkMentorDailyQuota(ports(999, free).ports, user)).toEqual({ ok: true });
    expect(await checkMentorDailyQuota(ports(999, plus).ports, { ...user, audienceGroup: "tester" })).toEqual({
      ok: true,
    });
  });
});

describe("checkGrammarCheckDailyQuota", () => {
  const user = { id: 4, audienceGroup: "product" as const, subscriptionPlan: "plus" as const };

  function ports(checksToday: number, grammarCheckDailyLimit: number | null) {
    const countRequestsInWindow = vi.fn().mockResolvedValue(checksToday);
    const plan: PlanLimitConfig = { ...free, name: "plus", grammarCheckDailyLimit };
    return {
      countRequestsInWindow,
      ports: {
        settings: settingsWith(vi.fn().mockResolvedValue(plan), vi.fn()),
        users,
        translationRequests: { countRequestsInWindow, getUserCreditsInWindow: vi.fn(), logTranslationRequest: vi.fn() },
      },
    };
  }

  it("allows a check under the cap, counting only grammar-check rows", async () => {
    const { ports: p, countRequestsInWindow } = ports(4, 5);
    expect(await checkGrammarCheckDailyQuota(p, user)).toEqual({ ok: true });
    expect(countRequestsInWindow).toHaveBeenCalledWith(4, "[grammarCheck]", expect.any(Date));
  });

  it("refuses once the cap is used, naming it", async () => {
    expect(await checkGrammarCheckDailyQuota(ports(5, 5).ports, user)).toEqual({ ok: false, limit: 5 });
  });

  it("reads a zero or a negative sentinel as 'not in the plan'", async () => {
    expect(await checkGrammarCheckDailyQuota(ports(0, 0).ports, user)).toEqual({ ok: false, limit: 0 });
    expect(await checkGrammarCheckDailyQuota(ports(0, -1).ports, user)).toEqual({ ok: false, limit: 0 });
  });

  it("never caps an unlimited plan, nor an internal role", async () => {
    expect(await checkGrammarCheckDailyQuota(ports(999, null).ports, user)).toEqual({ ok: true });
    expect(await checkGrammarCheckDailyQuota(ports(999, 0).ports, { ...user, audienceGroup: "admin" })).toEqual({
      ok: true,
    });
  });
});

describe("buildQuotaPorts", () => {
  it("maps the container slice and leaves subscriptions out when the channel has none", () => {
    const settings = settingsWith(vi.fn(), vi.fn());
    const translationRequestRepository = {
      countRequestsInWindow: vi.fn(),
      getUserCreditsInWindow: vi.fn(),
      logTranslationRequest: vi.fn(),
    };
    expect(buildQuotaPorts({ settings, userRepository: users, translationRequestRepository })).toEqual({
      settings,
      users,
      translationRequests: translationRequestRepository,
    });
    const subscriptionRepository = { findUnbilledEnd: vi.fn() };
    expect(
      buildQuotaPorts({ settings, userRepository: users, translationRequestRepository, subscriptionRepository })
        .subscriptions,
    ).toBe(subscriptionRepository);
  });
});
