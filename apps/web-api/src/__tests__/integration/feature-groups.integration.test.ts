/**
 * Spec — a feature moved in the admin panel, as the website sees it.
 * 1. A game put on Plus is locked for Free, in /api/me and at every route of it, and open on Plus.
 * 2. One kept to testers is not offered at all to anybody else, and its routes are closed.
 * 3. The plans say which of them has it. What was not moved stays open.
 * The setting itself is stubbed: a real row would move the game for every other test on this database.
 */
import { planFeatureAccessRepository } from "@polyglot/adapter-db";
import { createFeatureAccess, TESTER_GROUP } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { arrangeWebLearner, createWebHarness } from "../../test-helpers/integration/web-harness.js";

const withGroups = (groups: Record<string, string>) =>
  createWebHarness((base) => {
    const settings = Object.assign(Object.create(base.settings), { getFeatureGroups: async () => groups });
    const grants = { listOpenGrants: async () => [] };
    return {
      settings,
      featureAccess: createFeatureAccess({ settings, planFeatureAccess: planFeatureAccessRepository, grants }),
    };
  });

describe("feature groups (integration)", () => {
  it("sells a game with Plus", async () => {
    const harness = await withGroups({ snake: "plus", grammar: "plus" });
    const [free, plus] = await Promise.all([1, 2].map(() => arrangeWebLearner(uniqueTelegramId())));
    await harness.services.userRepository.updateSubscriptionPlan(free!, "free");
    await harness.services.userRepository.updateSubscriptionPlan(plus!, "plus");

    expect((await harness.as(free!).get("/api/me")).body).toMatchObject({
      access: { snake: "locked", grammar: "locked", feed: "ok" },
    });
    expect((await harness.as(plus!).get("/api/me")).body).toMatchObject({ access: { snake: "ok", grammar: "ok" } });

    const refused = { status: 403, body: { code: "feature_locked", feature: "snake" } };
    expect(await harness.as(free!).post("/api/games/snake", {})).toMatchObject(refused);
    expect(await harness.as(free!).post("/api/games/snake/starters", {})).toMatchObject(refused);
    expect((await harness.as(plus!).post("/api/games/snake", {})).status).not.toBe(403);
    expect((await harness.as(free!).post("/api/games/feed", {})).status).not.toBe(403);

    const { plans } = (await harness.as(free!).get("/api/plan")).body as {
      plans: { name: string; features: string[] }[];
    };
    const having = plans.filter(({ features }) => features.includes("snake")).map(({ name }) => name);
    expect(having).toEqual(["plus", "pro"]);
  });

  it("keeps a feature to testers", async () => {
    const harness = await withGroups({ articles: TESTER_GROUP, etymology: TESTER_GROUP });
    const [pro, tester] = await Promise.all([1, 2].map(() => arrangeWebLearner(uniqueTelegramId())));
    await harness.services.userRepository.updateSubscriptionPlan(pro!, "pro");
    await harness.services.userRepository.updateAudienceGroup(tester!, "tester");

    expect((await harness.as(pro!).get("/api/me")).body).toMatchObject({
      access: { articles: "off", etymology: "off" },
    });
    expect((await harness.as(pro!).get("/api/articles")).status).toBe(403);
    expect((await harness.as(tester!).get("/api/me")).body).toMatchObject({
      access: { articles: "ok", etymology: "ok" },
    });
    expect((await harness.as(tester!).get("/api/articles")).status).toBe(200);
  });
});
