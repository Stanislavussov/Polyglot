/**
 * Spec: the mock checkout grants a paid plan for nothing, so it runs only where
 * `MOCK_PAYMENTS` explicitly turns it on (the dev stack). Anywhere else —
 * production included, and any value nobody meant as "on" — buying is closed and
 * a subscription bought through the mock earlier is not renewed, so it runs out
 * at the end of the period it already has.
 */
import type { RenewableSubscription } from "@polyglot/core";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { createSalesFollowUp, mockPaymentAdapter, purchasePaymentPort, renewalPaymentPort } from "./payment.js";

const SUBSCRIPTION: RenewableSubscription = {
  id: 1,
  userId: 1,
  plan: "plus",
  provider: "mock",
  externalId: null,
  currentPeriodEnd: new Date("2026-10-01T00:00:00Z"),
};

const NOW = new Date("2026-10-01T00:30:00Z");

describe("purchasePaymentPort", () => {
  it.each(["on", "true", "1", "yes", " ON "])("opens the test checkout for MOCK_PAYMENTS=%j", (value) => {
    expect(purchasePaymentPort(value)).toBe(mockPaymentAdapter);
  });

  it.each([
    undefined,
    "",
    "off",
    "false",
    "0",
    "no",
    "enabled",
  ])("keeps buying closed for MOCK_PAYMENTS=%j", (value) => {
    expect(purchasePaymentPort(value)).toBeUndefined();
  });
});

describe("createSalesFollowUp", () => {
  it("runs twice an hour at most, however often it is called, and survives a failure", async () => {
    vi.useFakeTimers({ now: NOW });
    onTestFinished(() => void vi.useRealTimers());
    const finishOpenWork = vi.fn(async () => {}).mockRejectedValueOnce(new Error("database is down"));
    const followUp = createSalesFollowUp({ finishOpenWork });

    await followUp();
    await followUp();
    expect(finishOpenWork).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(30 * 60 * 1000);
    await followUp();
    expect(finishOpenWork).toHaveBeenCalledTimes(2);
  });
});

describe("renewalPaymentPort", () => {
  it("does not renew a mock subscription once test payments are closed", async () => {
    const result = await renewalPaymentPort(undefined).verifyRenewal(SUBSCRIPTION, NOW);

    expect(result.paid).toBe(false);
  });

  it("keeps renewing through the mock while test payments are on", async () => {
    const result = await renewalPaymentPort("on").verifyRenewal(SUBSCRIPTION, NOW);

    expect(result).toEqual({ paid: true, periodEnd: new Date("2026-11-01T00:00:00Z") });
  });

  it("never lets the mock renew a card subscription, nor ends one because this process has no card keys", async () => {
    const card = { ...SUBSCRIPTION, provider: "comgate" };

    await expect(renewalPaymentPort("on", {}).verifyRenewal(card, NOW)).rejects.toThrow("Comgate is not configured");
  });
});
