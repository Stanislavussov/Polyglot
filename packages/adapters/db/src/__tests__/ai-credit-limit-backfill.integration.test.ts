/**
 * The deploy-time backfill for `ai_credits_per_day` (`ai-credit-limit-backfill.ts`,
 * driven from `deploy.yml`).
 *
 * It must hand each never-configured plan exactly the budget it had before the
 * split (its `translation_limit`, NULL included) and must never mistake an admin's
 * explicit NULL — "unmetered" — for a never-configured plan.
 *
 * Plan rows are global across the lane, so the test owns uniquely named plans and
 * asserts only those.
 */
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { AI_CREDITS_UNSET, backfillAiCreditLimits } from "../repositories/ai-credit-limit-backfill.js";
import { rateLimitPlanRepository } from "../repositories/rate-limit-plan.repository.js";

async function arrangePlan(name: string, translationLimit: number | null, aiCreditsPerDay: number | null) {
  await rateLimitPlanRepository.upsert({
    name,
    label: name,
    translationLimit,
    creditCost: 1,
    videoLimit: null,
    videoWindow: "none",
    mentorDailyLimit: null,
    grammarCheckDailyLimit: null,
    aiCreditsPerDay,
    dailyCreditCeiling: null,
    priceUsdCents: null,
    isActive: true,
    isDefault: false,
    aiModelId: null,
  });
}

async function budgetOf(name: string): Promise<number | null | undefined> {
  return (await rateLimitPlanRepository.findByName(name))?.aiCreditsPerDay;
}

describe("AI credit limit backfill (integration)", () => {
  it("gives never-configured plans their old budget and leaves admin choices alone, once", async () => {
    // Arrange
    const suffix = randomUUID().slice(0, 8);
    const metered = `ac-metered-${suffix}`;
    const unmetered = `ac-unmetered-${suffix}`;
    const adminNull = `ac-admin-null-${suffix}`;
    const adminNumber = `ac-admin-40-${suffix}`;
    const names = [metered, unmetered, adminNull, adminNumber];
    await arrangePlan(metered, 30, AI_CREDITS_UNSET);
    await arrangePlan(unmetered, null, AI_CREDITS_UNSET);
    await arrangePlan(adminNull, 30, null);
    await arrangePlan(adminNumber, 30, 40);

    try {
      // Act
      const first = await backfillAiCreditLimits();

      // Assert
      const mine = new Set(names);
      expect(first.filter((row) => mine.has(row.plan)).sort((a, b) => a.plan.localeCompare(b.plan))).toEqual(
        [
          { plan: metered, aiCreditsPerDay: 30 },
          { plan: unmetered, aiCreditsPerDay: null },
        ].sort((a, b) => a.plan.localeCompare(b.plan)),
      );
      expect(await budgetOf(metered)).toBe(30);
      expect(await budgetOf(unmetered)).toBeNull();
      expect(await budgetOf(adminNull)).toBeNull();
      expect(await budgetOf(adminNumber)).toBe(40);

      const second = await backfillAiCreditLimits();
      expect(second.filter((row) => mine.has(row.plan))).toEqual([]);
    } finally {
      for (const name of names) await rateLimitPlanRepository.delete(name);
    }
  });
});
