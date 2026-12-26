/**
 * What the admin panel's Features page says, on a real Postgres.
 *
 * Spec:
 * - A feature's uses in the bot, on the website and in the extension are one row; its AI calls stand next to them.
 * - Whoever used it on two days came back; a use with no account counts as a use and as nobody.
 * - The team is left out unless asked for; so are other periods, places and plans.
 * - A period is compared with the one before it only when that one was recorded from its first day.
 * - Calls made outside any feature are shown, not lost; spoken words are counted as having no known price.
 * - A person's spending is split by feature; what belongs to no account is a row of its own, so the total adds up.
 *
 * The database is shared by the whole lane, so every case is told apart by its own feature or plan.
 */
import { randomUUID } from "node:crypto";
import type { AIRequestLog, ProductFeature } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { getDb } from "../connection.js";
import { aiRequestLatencyRepository } from "../repositories/ai-request-latency.repository.js";
import { featureStatsRepository, UNATTRIBUTED } from "../repositories/feature-stats.repository.js";
import { productEvents, users } from "../schema.js";
import { uniqueTelegramId } from "../test-helpers/integration/id-factory.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const PHOTO: ProductFeature = "photo";

async function seedUser(audienceGroup: "product" | "admin" = "product"): Promise<number> {
  const [user] = await getDb()
    .insert(users)
    .values({ telegramId: uniqueTelegramId(), username: "learner", audienceGroup })
    .returning();
  return user!.id;
}

/** A plan of its own keeps one case's rows apart from every other's. */
const ownPlan = () => randomUUID().slice(0, 30);

const use = (plan: string, userId: number | null, context: string, daysAgo = 0) =>
  getDb()
    .insert(productEvents)
    .values({ event: "feature.run", context, plan, userId, createdAt: new Date(Date.now() - daysAgo * DAY_MS) });

const call = (plan: string, log: Partial<AIRequestLog>) =>
  aiRequestLatencyRepository.record({
    model: "test/model",
    requestKind: "object",
    tokens: { input: 100, output: 20 },
    cost_usd: 0.25,
    duration_ms: 1000,
    success: true,
    plan,
    ...log,
  });

describe("feature stats (integration)", () => {
  it("puts uses from every place next to what the AI calls cost", async () => {
    const plan = ownPlan();
    const [one, two] = [await seedUser(), await seedUser()];
    await use(plan, one, "photo");
    await use(plan, one, "bot.photo", 2);
    await use(plan, two, "extension.photo");
    await use(plan, null, "photo");
    await call(plan, { userId: one, feature: PHOTO, channel: "bot" });
    await call(plan, { userId: two, feature: PHOTO, channel: "web", success: false, cost_usd: 0 });

    const { features, total, byPerson } = await featureStatsRepository.overview({ days: 7, plan });

    const photo = {
      uses: 4,
      users: 2,
      returningUsers: 1,
      aiCalls: 2,
      aiFailed: 1,
      inputTokens: 200,
      outputTokens: 40,
      costUsd: 0.25,
      unpricedCalls: 0,
      avgDurationMs: 1000,
    };
    expect(features).toEqual([{ key: "photo", ...photo }]);
    expect(total).toEqual({ key: "total", ...photo });
    expect(byPerson.map(({ key, uses }) => [key, uses])).toEqual([
      [`learner #${one}`, 2],
      [`learner #${two}`, 1],
    ]);
  });

  it("says who spent what, feature by feature", async () => {
    const plan = ownPlan();
    const [one, two] = [await seedUser(), await seedUser("admin")];
    await use(plan, one, "bot.photo");
    await call(plan, { userId: one, feature: PHOTO, channel: "bot" });
    await call(plan, { userId: one, feature: "mentor", channel: "web", cost_usd: 0.5 });
    await call(plan, { userId: two, feature: "mentor", channel: "web" });
    await call(plan, {});

    const seen = async (includeTeam: boolean) =>
      Object.fromEntries(
        (await featureStatsRepository.byPerson({ days: 7, plan, includeTeam })).map(({ person, features }) => [
          person?.id ?? "nobody",
          Object.fromEntries(features.map(({ key, uses, aiCalls, costUsd }) => [key, [uses, aiCalls, costUsd]])),
        ]),
      );

    const learner = { photo: [1, 1, 0.25], mentor: [0, 1, 0.5] };
    const nobody = { [UNATTRIBUTED]: [0, 1, 0.25] };
    expect(await seen(false)).toEqual({ [one]: learner, nobody });
    expect(await seen(true)).toEqual({ [one]: learner, [two]: { mentor: [0, 1, 0.25] }, nobody });
  });

  it("splits one feature by day, place, plan and model", async () => {
    const plan = ownPlan();
    const userId = await seedUser();
    await use(plan, userId, "bot.photo", 1);
    await use(plan, userId, "photo");
    await use(plan, userId, "friends");
    await call(plan, { userId, feature: PHOTO, channel: "bot", model: "test/seeing" });

    const detail = await featureStatsRepository.detail("photo", { days: 7, plan });

    expect(detail.byDay.map(({ uses }) => uses)).toEqual([1, 1]);
    expect(detail.byChannel.map(({ key, uses, aiCalls }) => [key, uses, aiCalls]).sort()).toEqual([
      ["bot", 1, 1],
      ["web", 1, 0],
    ]);
    expect(detail.byPlan.map(({ key, uses }) => [key, uses])).toEqual([[plan, 2]]);
    expect(detail.byModel.map(({ key, aiCalls }) => [key, aiCalls])).toEqual([["test/seeing", 1]]);
  });

  it("leaves out the team, other periods and other places", async () => {
    const plan = ownPlan();
    const [learner, admin] = [await seedUser(), await seedUser("admin")];
    await use(plan, learner, "photo");
    await use(plan, learner, "photo", 20);
    await use(plan, admin, "bot.photo");
    await call(plan, { userId: admin, feature: PHOTO, channel: "bot" });

    const uses = async (filter: Partial<Parameters<typeof featureStatsRepository.overview>[0]>) =>
      (await featureStatsRepository.overview({ days: 7, plan, ...filter })).total;
    expect(await uses({})).toMatchObject({ uses: 1, aiCalls: 0 });
    expect(await uses({ days: 30 })).toMatchObject({ uses: 2 });
    expect(await uses({ includeTeam: true })).toMatchObject({ uses: 2, aiCalls: 1 });
    expect(await uses({ includeTeam: true, channel: "bot" })).toMatchObject({ uses: 1, aiCalls: 1 });
  });

  it("compares with the days before, once they were recorded in full", async () => {
    const plan = ownPlan();
    const userId = await seedUser();
    // Older than anything another case seeds, so 60 days are never on record in full.
    await use(plan, userId, "photo", 40);
    await use(plan, userId, "photo", 10);
    await use(plan, userId, "photo", 1);
    await use(plan, userId, "photo", 2);

    expect((await featureStatsRepository.detail("photo", { days: 7, plan })).previous).toMatchObject({ uses: 1 });
    expect((await featureStatsRepository.detail("photo", { days: 60, plan })).previous).toBeNull();
  });

  it("shows calls of no feature, and spoken words as having no known price", async () => {
    const plan = ownPlan();
    await call(plan, {});
    await call(plan, { feature: "pronunciation", requestKind: "speech", cost_usd: 0 });

    const { features } = await featureStatsRepository.overview({ days: 7, plan });

    expect(features.map(({ key, unpricedCalls }) => [key, unpricedCalls]).sort()).toEqual([
      ["pronunciation", 1],
      [UNATTRIBUTED, 0],
    ]);
  });
});
