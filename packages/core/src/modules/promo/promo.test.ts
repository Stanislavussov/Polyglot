import { describe, expect, it } from "vitest";
import type { FeatureGrant, PromoCode } from "../../ports/promo.repository.js";
import { closingFeatures, decideGrantAction, normalizePromoCode, planGiftStart, refusePromoCode } from "./promo.js";

const NOW = new Date("2026-03-01T10:00:00Z");
const day = (offset: number) => new Date(NOW.getTime() + offset * 24 * 60 * 60 * 1000);

const code = (patch: Partial<PromoCode> = {}): PromoCode => ({
  code: "SPRING",
  features: ["etymology"],
  limits: null,
  plan: null,
  days: 60,
  maxActivations: null,
  activations: 0,
  validUntil: null,
  isActive: true,
  ...patch,
});

const grant = (patch: Partial<FeatureGrant> = {}): FeatureGrant => ({
  id: 1,
  userId: 1,
  features: ["etymology"],
  limits: null,
  plan: null,
  subscriptionId: null,
  promoCode: "SPRING",
  grantedAt: day(-57),
  expiresAt: day(3),
  extendedAt: null,
  noticedAt: null,
  ...patch,
});

describe("normalizePromoCode", () => {
  it("forgives case and spaces", () => {
    expect(normalizePromoCode("  spring 26 ")).toBe("SPRING26");
  });

  it.each(["", "abc", "весна26", "a_b_c_d", "x".repeat(31)])("refuses %j", (raw) => {
    expect(normalizePromoCode(raw)).toBeNull();
  });
});

describe("refusePromoCode", () => {
  it("lets a working code through", () => {
    expect(refusePromoCode(code({ maxActivations: 5, activations: 4, validUntil: day(1) }), NOW)).toBeNull();
  });

  it.each([
    ["missing", null, "unknown"],
    ["switched off", code({ isActive: false }), "unknown"],
    ["past its date", code({ validUntil: NOW }), "expired"],
    ["fully used", code({ maxActivations: 5, activations: 5 }), "used_up"],
  ] as const)("refuses a code that is %s", (_name, promo, reason) => {
    expect(refusePromoCode(promo, NOW)).toBe(reason);
  });
});

describe("planGiftStart", () => {
  const running = (provider: string, plan: string, end = day(5)) => ({
    plan,
    active: { provider, plan, currentPeriodEnd: end },
  });

  it.each([
    ["someone on Free starts today", { plan: "free", active: null }, "pro", NOW],
    ["the free first week is added", running("trial", "pro"), "plus", day(5)],
    ["the same gift is added", running("gift", "pro"), "pro", day(5)],
    ["a reward of the same plan is added", running("reward", "plus"), "plus", day(5)],
    ["a better plan starts at once", running("gift", "plus"), "pro", NOW],
    ["a gift already over holds nothing back", running("gift", "pro", day(-1)), "plus", NOW],
    ["a worse plan never replaces a better gift", running("gift", "pro"), "plus", null],
    ["a paid subscription is left alone", running("comgate", "plus"), "pro", null],
    ["even one whose payment is late", running("comgate", "plus", day(-1)), "pro", null],
    ["so is a plan set by hand without an end", { plan: "unlimited", active: null }, "pro", null],
  ] as const)("%s", (_name, current, gift, start) => {
    expect(planGiftStart(current, gift, NOW)).toEqual(start);
  });
});

describe("closingFeatures", () => {
  it("leaves out what the plan has or a longer grant keeps", () => {
    const ending = grant({ features: ["etymology", "mentor", "pronunciation"] });
    const longer = grant({ id: 2, features: ["mentor"], expiresAt: null });
    const shorter = grant({ id: 3, features: ["pronunciation"], expiresAt: day(1) });
    expect(closingFeatures(ending, new Set(["etymology"]), [ending, longer, shorter])).toEqual(["pronunciation"]);
  });
});

describe("decideGrantAction", () => {
  const decide = (patch: Partial<Parameters<typeof decideGrantAction>[0]> = {}) =>
    decideGrantAction({ grant: grant(), now: NOW, closing: ["etymology"], uses: 5, wordsSaved: 0, ...patch }).kind;

  it("says it once, a few days before the end, to someone who used it", () => {
    expect(decide()).toBe("notice");
    expect(decide({ grant: grant({ noticedAt: day(-1) }) })).toBe("skip");
  });

  it.each([
    ["it was never used", { uses: 0 }],
    ["nothing really closes", { closing: [] }],
    ["the end is still far", { grant: grant({ expiresAt: day(5) }) }],
    ["it is already over", { grant: grant({ expiresAt: NOW }) }],
    ["it never ends", { grant: grant({ expiresAt: null }) }],
    ["the gift was only a few days", { grant: grant({ grantedAt: day(-4), expiresAt: day(3) }) }],
  ])("stays silent when %s", (_name, patch) => {
    expect(decide({ wordsSaved: 100, ...patch })).toBe("skip");
  });

  it("gives someone who studies two more weeks, once", () => {
    const input = { grant: grant(), now: NOW, closing: ["etymology"], uses: 1, wordsSaved: 30 };
    expect(decideGrantAction(input)).toEqual({ kind: "extend", expiresAt: day(17) });
    expect(decide({ grant: grant({ extendedAt: day(-14) }), wordsSaved: 100 })).toBe("notice");
    expect(decide({ wordsSaved: 29 })).toBe("notice");
  });
});
