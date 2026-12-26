/**
 * Spec — an activity moved in the admin panel, as the bot sees it.
 * 1. Put on Plus, it refuses a Free learner with the plans, by its command and in its mode, and lets Plus in.
 * 2. Kept to testers, it leaves the Learn menu of everybody else, and its command says it is not open: no plan sells it.
 * 3. Switched off, it leaves the Learn menu of an admin too, and its command says it is not open.
 * The setting is stubbed: a real row would move the activity for every other test on this database.
 */
import { planFeatureAccessRepository, userRepository } from "@polyglot/adapter-db";
import { createFeatureAccess, TESTER_GROUP, t, withSwitches } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { arrangeOnboardedTranslator } from "../../test-helpers/integration/arrange.js";
import { type BotHarness, createBotHarness, messageUpdate } from "../../test-helpers/integration/bot-harness.js";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";

function withGroups(groups: Record<string, string>): BotHarness {
  const harness = createBotHarness({ settings: { getFeatureGroups: async () => groups } });
  harness.services.featureAccess = createFeatureAccess({
    settings: harness.services.settings,
    planFeatureAccess: planFeatureAccessRepository,
    grants: { listOpenGrants: async () => [] },
    testAccounts: { isTestAccount: async () => false },
  });
  return harness;
}

async function say(harness: BotHarness, telegramId: number, text: string) {
  harness.reset();
  await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text }));
  const last = harness.sent.filter((call) => call.method === "sendMessage").at(-1);
  return { text: String(last?.payload.text), buttons: JSON.stringify(last?.payload.reply_markup ?? {}) };
}

describe("feature groups (integration)", () => {
  it("sells the grammar check and the word picks with Plus", async () => {
    const harness = withGroups({ grammar: "plus", pick: "plus" });
    const [free, plus] = [uniqueTelegramId(), uniqueTelegramId()];
    const freeId = await arrangeOnboardedTranslator(free, { plan: "free" });
    const plusId = await arrangeOnboardedTranslator(plus, { plan: "plus" });

    for (const command of ["/check", "/pick"]) {
      const refused = await say(harness, free, command);
      expect(refused.buttons).toContain("plan:buy:plus");
    }
    expect((await say(harness, free, "/check")).text).toContain(t("web.learn.hub.grammar.title", "en"));
    expect((await userRepository.getSettings(freeId))?.activeMode).toBe("translate");

    await say(harness, plus, "/check");
    expect((await userRepository.getSettings(plusId))?.activeMode).toBe("grammar");
    expect((await say(harness, free, "/learn")).buttons).toContain("lrn:pick");
  });

  it("keeps the videos to testers", async () => {
    const harness = withGroups({ videos: TESTER_GROUP });
    const learner = uniqueTelegramId();
    const userId = await arrangeOnboardedTranslator(learner, { plan: "pro" });

    expect((await say(harness, learner, "/learn")).buttons).not.toContain("lrn:videos");
    const refused = await say(harness, learner, "/videos");
    expect(refused.text).toBe(t("web.paid.closed", "en"));
    expect(refused.buttons).not.toContain("plan:buy");

    await userRepository.updateAudienceGroup(userId, "tester");
    expect((await say(harness, learner, "/learn")).buttons).toContain("lrn:videos");
    expect((await say(harness, learner, "/videos")).text).not.toBe(t("web.paid.closed", "en"));
  });

  it("switches the videos off for everybody", async () => {
    const harness = withGroups(withSwitches({}, { videos: false }));
    const admin = uniqueTelegramId();
    await userRepository.updateAudienceGroup(await arrangeOnboardedTranslator(admin, { plan: "pro" }), "admin");

    expect((await say(harness, admin, "/learn")).buttons).not.toContain("lrn:videos");
    const refused = await say(harness, admin, "/videos");
    expect(refused.text).toBe(t("web.paid.closed", "en"));
    expect(refused.buttons).not.toContain("plan:buy");
  });
});
