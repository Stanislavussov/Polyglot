/**
 * Renewal of a subscription bought through the test checkout, against real Postgres.
 *
 * Spec: once test payments are closed (production), a plan bought through the mock
 * is not renewed. At the end of the period it already has, the row expires and the
 * user drops to Free. While test payments are on (the dev stack), it keeps renewing.
 *
 * The sweep is `sweepRenewals`: the scheduler's own wiring, narrowed to this test's user.
 */
import { subscriptionRepository, userRepository } from "@polyglot/adapter-db";
import { describe, expect, it } from "vitest";
import { arrangeOnboardedTranslator } from "../../test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { sweepRenewals } from "../../test-helpers/integration/renewal-sweep.js";

/** A Plus subscription bought through the mock, whose period ended a minute ago. */
async function arrangeLapsedMockSubscriber() {
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId);
  await userRepository.updateSubscriptionPlan(userId, "plus");
  const row = await subscriptionRepository.create({
    userId,
    plan: "plus",
    currentPeriodEnd: new Date(Date.now() - 60_000),
    provider: "mock",
    externalId: null,
  });
  return { userId, row };
}

describe("renewing a plan bought through the test checkout (integration)", () => {
  it("lets it run out and drops the user to Free once test payments are closed", async () => {
    // Arrange
    const { userId } = await arrangeLapsedMockSubscriber();

    // Act
    const result = await sweepRenewals(userId);

    // Assert — the row is closed out and the plan pointer is back on Free.
    expect(result).toMatchObject({ renewed: 0, expired: 1 });
    expect(await subscriptionRepository.findActiveByUser(userId)).toBeNull();
    expect((await userRepository.findById(userId))?.subscriptionPlan).toBe("free");
  });

  it("keeps renewing it while test payments are on", async () => {
    // Arrange
    const { userId, row } = await arrangeLapsedMockSubscriber();

    // Act
    const result = await sweepRenewals(userId, { mock: "on" });

    // Assert — same row, a month further on, and still Plus.
    expect(result).toMatchObject({ renewed: 1, expired: 0 });
    const active = await subscriptionRepository.findActiveByUser(userId);
    expect(active?.id).toBe(row.id);
    expect(active!.currentPeriodEnd.getTime()).toBeGreaterThan(Date.now());
    expect((await userRepository.findById(userId))?.subscriptionPlan).toBe("plus");
  });
});
