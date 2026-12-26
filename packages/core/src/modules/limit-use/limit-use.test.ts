/**
 * What the admin panel says about one person's limits.
 *
 * Spec:
 * - Every counter shows what was spent in its own window: the learner's day, the calendar month.
 * - The number is the one the product refuses by: the plan's, or a larger one opened personally.
 * - A number alone is not access: what the person cannot open is not included, whatever its number.
 * - A role has no plan limits, but keeps the safety ceilings.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PlanLimitConfig } from "../../ports/settings.port.js";
import type { QuotaSubject } from "../entitlements/quota.js";
import { type LimitUseDeps, readLimitUse } from "./limit-use.js";

const NOW = new Date("2026-12-25T17:00:00Z");
const MOSCOW_MIDNIGHT = new Date("2026-12-24T21:00:00Z");
const MONTH_START = new Date("2026-12-01T00:00:00Z");

const plus: PlanLimitConfig = {
  name: "plus",
  label: "Plus",
  translationLimit: null,
  creditCost: 1,
  videoLimit: 20,
  videoWindow: "monthly",
  mentorDailyLimit: 30,
  grammarCheckDailyLimit: 50,
  dailyCreditCeiling: 600,
  priceUsdCents: 500,
  isActive: true,
  isDefault: false,
};
const free: PlanLimitConfig = {
  ...plus,
  name: "free",
  translationLimit: 30,
  videoLimit: 0,
  videoWindow: "none",
  mentorDailyLimit: 0,
  grammarCheckDailyLimit: 5,
  priceUsdCents: null,
};

const daily = { dailyByPlan: { free: 5, plus: 25 } };

function deps(plan: PlanLimitConfig, options: { features?: string[]; opened?: number } = {}) {
  const grants = options.opened
    ? [{ features: ["extension"], limits: { extension: { count: options.opened, window: "day" } } }]
    : [];
  const countRequestsInWindow = vi.fn(async (_id: number, tag: string) => (tag === "[mentor]" ? 12 : 3));
  const getUserCreditsInWindow = vi.fn(async (_id: number, since: Date) =>
    since.getTime() === MONTH_START.getTime() ? 28 : 9,
  );
  const config = async () => daily;
  const all = {
    settings: {
      getPlanLimit: async () => plan,
      getPlanLimits: async () => [free, plus],
      getQuickLookupConfig: config,
      getPhotoWordsConfig: config,
      getPhotoTranslateConfig: config,
      getWordExplainConfig: config,
      getMemeTalkConfig: config,
      getConversationConfig: async () => ({ minutesPerMonth: { free: 3, plus: 60 }, lessonsPerMonth: { plus: 2 } }),
    },
    userRepository: { getSettings: async () => ({ timezone: "Europe/Moscow" }) },
    translationRequestRepository: { countRequestsInWindow, getUserCreditsInWindow },
    subscriptionRepository: { findUnbilledEnd: async () => null },
    videoVocabularyRepository: { getMonthlyUsageCount: async () => 4, getLifetimeUsageCount: async () => 9 },
    conversationRepository: { speechSecondsSince: async () => 90, lessonsRecordedSince: async () => 1 },
    promoRepository: { listOpenGrants: async () => grants },
    featureAccess: { listFeatures: async () => new Set(options.features ?? ["grammar", "photo"]) },
  };
  return { all: all as unknown as LimitUseDeps, countRequestsInWindow };
}

const person = (subscriptionPlan: string, audienceGroup: QuotaSubject["audienceGroup"] = "product"): QuotaSubject => ({
  id: 7,
  audienceGroup,
  subscriptionPlan,
});

async function read(services: LimitUseDeps, user: QuotaSubject) {
  const rows = await readLimitUse(services, user, NOW);
  return Object.fromEntries(rows.map(({ id, ...row }) => [id, row]));
}

describe("readLimitUse", () => {
  beforeEach(() => void vi.useFakeTimers({ now: NOW, toFake: ["Date"] }));
  afterEach(() => void vi.useRealTimers());

  it("counts each limit in its own window", async () => {
    const { all, countRequestsInWindow } = deps(plus, { features: ["mentor", "videos", "talk", "lesson"] });

    const limits = await read(all, person("plus"));

    expect(limits.mentor).toEqual({ used: 12, limit: 30, included: true, per: "day" });
    expect(limits.credits).toEqual({ used: 9, limit: 600, included: true, per: "day" });
    expect(limits.translation).toEqual({ used: 28, limit: null, included: true, per: "month" });
    expect(limits.videos).toEqual({ used: 4, limit: 20, included: true, per: "month" });
    expect(limits.talk).toMatchObject({ used: 2, limit: 60, per: "month" });
    expect(limits.lesson).toMatchObject({ used: 1, limit: 2, per: "month" });
    expect(countRequestsInWindow).toHaveBeenCalledWith(7, "[mentor]", MOSCOW_MIDNIGHT);
  });

  it("does not call a number access", async () => {
    const limits = await read(deps(free).all, person("free"));

    expect(limits.translation).toMatchObject({ used: 28, limit: 30, included: true });
    expect(limits.credits).toMatchObject({ limit: 30 });
    expect(limits.photo).toMatchObject({ limit: 5, included: true });
    expect(limits.photoTranslate).toMatchObject({ limit: 5, included: false });
    expect(limits.mentor).toMatchObject({ included: false });
    expect(limits.videos).toMatchObject({ limit: 0, included: false });
    expect(limits.talk).toMatchObject({ limit: 3, included: false });
  });

  it("takes the number opened personally when it is the larger one", async () => {
    expect((await read(deps(free, { opened: 150 }).all, person("free"))).extension).toMatchObject({
      limit: 150,
      included: true,
    });
    expect((await read(deps(plus, { opened: 10 }).all, person("plus"))).extension).toMatchObject({ limit: 25 });
  });

  it("leaves a tester only the safety ceilings", async () => {
    const limits = await read(deps(free, { features: ["mentor", "photo"] }).all, person("free", "tester"));

    expect(limits.translation).toMatchObject({ limit: null });
    expect(limits.mentor).toMatchObject({ limit: null, included: true });
    expect(limits.talk).toMatchObject({ limit: null });
    expect(limits.credits).toMatchObject({ limit: 1000 });
    expect(limits.photo).toMatchObject({ limit: 300 });
  });
});
