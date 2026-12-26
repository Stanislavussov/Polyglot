/**
 * The limits the admin panel shows for one person, on a real Postgres.
 *
 * Spec: what a person spends through the product's own ledger is what the panel counts, against the number of their
 * plan as it is stored, or the one opened for them personally.
 */
import { promoRepository, settingsAdapter, translationRequestRepository, userRepository } from "@polyglot/adapter-db";
import { type LimitUse, recordAiUsage } from "@polyglot/core";
import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import { statsRoutes } from "./stats.js";

async function limitsOf(userId: number): Promise<Record<string, LimitUse>> {
  const app = Fastify();
  await app.register(statsRoutes);
  const response = await app.inject({ url: `/stats/people/${userId}/limits` });
  await app.close();
  expect(response.statusCode).toBe(200);
  return Object.fromEntries(response.json().map((row: LimitUse) => [row.id, row]));
}

describe("a person's limits (integration)", () => {
  it("counts what they spent against their own numbers", async () => {
    const { id } = await userRepository.create({ username: "spender" });
    const ports = { translationRequests: translationRequestRepository };
    await recordAiUsage(ports, id, "photoWords", 0);
    await recordAiUsage(ports, id, "photoWords", 0);
    await recordAiUsage(ports, id, "grammarCheck", 2);

    const [free, photo, extension] = await Promise.all([
      settingsAdapter.getPlanLimit("free"),
      settingsAdapter.getPhotoWordsConfig(),
      settingsAdapter.getQuickLookupConfig(),
    ]);
    const before = await limitsOf(id);
    expect(before.photo).toMatchObject({ used: 2, limit: photo.dailyByPlan.free, included: true });
    expect(before.grammar).toMatchObject({ used: 1, limit: free?.grammarCheckDailyLimit });
    expect(before.credits).toMatchObject({ used: 2 });
    expect(before.translation).toMatchObject({ used: 2, limit: free?.translationLimit });
    expect(before.extension).toMatchObject({ used: 0, limit: extension.dailyByPlan.free });
    expect(before.mentor).toMatchObject({ included: false });

    const more = (extension.dailyByPlan.free ?? 0) + 120;
    const terms = {
      plan: null,
      features: ["extension"],
      limits: { extension: { count: more, window: "day" as const } },
      days: null,
    };
    await promoRepository.grantByHand(id, terms, new Date());
    expect((await limitsOf(id)).extension).toMatchObject({ limit: more });
  });
});
