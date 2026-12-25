/**
 * What the web shell may offer, answered once by /api/me.
 *
 * Spec:
 * - The web has no "What's new" list, so /api/me offers none — to a tester neither.
 * - Progress is a menu item only while the motivation feature is switched on; switched off,
 *   the menu leaves it out instead of opening a page that says "not available".
 * - `access` names every paid feature by id: "locked" on a plan without it, "ok" on a plan with it and for a
 *   tester; "off" when it is switched off for everyone, whatever the plan.
 * - Which plan has what is configuration: an edit in the admin panel, or a feature opened for one person, changes
 *   `access` on the next request.
 * - The plan is named as the plan page names it, and every answer to a signed-in learner carries the current plan in a
 *   header, so a page left open notices a change made elsewhere.
 */

import { planFeatureAccessRepository, rateLimitPlanRepository } from "@polyglot/adapter-db";
import { PAID_FEATURE_IDS } from "@polyglot/core";
import { LEARNER_PLAN_HEADER } from "@polyglot/core/web-release";
import { afterAll, describe, expect, it } from "vitest";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { arrangeWebLearner, createWebHarness } from "../../test-helpers/integration/web-harness.js";

// Its own plan: the real ones are shared with the tests that run beside this one.
const CONFIGURED_PLAN = "it-web-access";

afterAll(async () => {
  await rateLimitPlanRepository.delete(CONFIGURED_PLAN);
});

describe("GET /api/me features (integration)", () => {
  it("offers no What's new, even to a tester", async () => {
    // Arrange
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    await harness.services.userRepository.updateAudienceGroup(userId, "tester");

    // Act
    const me = await harness.as(userId).get("/api/me");

    // Assert
    expect(me.status).toBe(200);
    expect((me.body as { features: Record<string, boolean> }).features).not.toHaveProperty("changes");
  });

  it("reports Progress off while motivation is switched off", async () => {
    // Arrange
    const harness = await createWebHarness((base) => ({
      settings: Object.assign(Object.create(base.settings), {
        getMotivationConfig: async () => ({ ...(await base.settings.getMotivationConfig()), enabled: false }),
      }),
    }));
    const userId = await arrangeWebLearner(uniqueTelegramId());

    // Act
    const me = await harness.as(userId).get("/api/me");

    // Assert
    expect((me.body as { features: { progress: boolean } }).features.progress).toBe(false);
  });

  it("reports Progress on while motivation is switched on", async () => {
    // Arrange
    const harness = await createWebHarness((base) => ({
      settings: Object.assign(Object.create(base.settings), {
        getMotivationConfig: async () => ({ ...(await base.settings.getMotivationConfig()), enabled: true }),
      }),
    }));
    const userId = await arrangeWebLearner(uniqueTelegramId());

    // Act
    const me = await harness.as(userId).get("/api/me");

    // Assert
    expect((me.body as { features: { progress: boolean } }).features.progress).toBe(true);
  });

  const withVoice = (enabled: boolean) =>
    createWebHarness((base) => ({
      settings: Object.assign(Object.create(base.settings), {
        getTtsConfig: async () => ({ ...(await base.settings.getTtsConfig()), enabled, modelId: "tts" }),
        getSttConfig: async () => ({ ...(await base.settings.getSttConfig()), enabled, modelId: "stt" }),
      }),
    }));
  /** Only what is sold one by one; games and activities have their own test. */
  const accessOf = async (harness: Awaited<ReturnType<typeof withVoice>>, userId: number) => {
    const { access } = (await harness.as(userId).get("/api/me")).body as { access: Record<string, string> };
    return Object.fromEntries(PAID_FEATURE_IDS.map((id) => [id, access[id]]));
  };
  const all = (state: string) => ({
    video: state,
    clarification: state,
    pronunciation: state,
    voiceInput: state,
    mentor: state,
    etymology: state,
    photoTranslate: state,
  });

  it("locks every paid feature on Free and opens them on Pro and to a tester", async () => {
    const harness = await withVoice(true);
    const [free, pro, tester] = await Promise.all([1, 2, 3].map(() => arrangeWebLearner(uniqueTelegramId())));
    await harness.services.userRepository.updateSubscriptionPlan(pro!, "pro");
    await harness.services.userRepository.updateAudienceGroup(tester!, "tester");

    expect(await accessOf(harness, free!)).toEqual(all("locked"));
    expect(await accessOf(harness, pro!)).toEqual(all("ok"));
    expect(await accessOf(harness, tester!)).toEqual(all("ok"));
  });

  it("follows the plan's configuration on the next request", async () => {
    await rateLimitPlanRepository.upsert({
      name: CONFIGURED_PLAN,
      label: "Configured",
      translationLimit: null,
      creditCost: 1,
      videoLimit: null,
      videoWindow: "none",
      mentorDailyLimit: null,
      grammarCheckDailyLimit: null,
      dailyCreditCeiling: null,
      priceUsdCents: null,
      isActive: false,
      isDefault: false,
      aiModelId: null,
    });
    const harness = await withVoice(true);
    const userId = await arrangeWebLearner(uniqueTelegramId());
    await harness.services.userRepository.updateSubscriptionPlan(userId, CONFIGURED_PLAN);
    expect(await accessOf(harness, userId)).toEqual(all("locked"));

    await planFeatureAccessRepository.setFeaturesForPlan(CONFIGURED_PLAN, ["pronunciation"]);
    expect(await accessOf(harness, userId)).toEqual({ ...all("locked"), pronunciation: "ok" });
  });

  it("names the same plan as the plan page, and tells an open page that it changed", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const learner = harness.as(userId);
    expect((await learner.get("/api/settings")).headers[LEARNER_PLAN_HEADER]).toBe("free");

    // As the bot, a payment notice or an admin does it: past the open page.
    await harness.services.userRepository.updateSubscriptionPlan(userId, "pro");

    expect((await learner.get("/api/settings")).headers[LEARNER_PLAN_HEADER]).toBe("pro");
    const me = (await learner.get("/api/me")).body as { plan: string; planLabel: string };
    const page = (await learner.get("/api/plan")).body as { current: { name: string; label: string } };
    expect({ name: me.plan, label: me.planLabel }).toEqual({ name: page.current.name, label: page.current.label });
  });

  it("reports a feature switched off for everyone as off, not as something to buy", async () => {
    const harness = await withVoice(false);
    const userId = await arrangeWebLearner(uniqueTelegramId());
    expect(await accessOf(harness, userId)).toMatchObject({
      pronunciation: "off",
      voiceInput: "off",
      mentor: "locked",
    });
  });
});
