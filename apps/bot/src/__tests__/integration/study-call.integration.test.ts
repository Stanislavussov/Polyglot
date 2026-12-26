/**
 * The call to study, from the scheduler's tick to the message (real Postgres, fake Telegram and push service):
 * - a learner on the Ascent gets today's plan with a link to it in place of the word, once a day; the next slot is a word;
 * - on the website's channel it is a push that opens the plan;
 * - a learner without the Ascent gets it on a short route of their own;
 * - nobody else gets it: studying without the Ascent, without access to it, or done for today; they get their word.
 */
import {
  learningPathRepository,
  notificationDeliveryRepository,
  notificationRepository,
  placementRepository,
  pushSubscriptionRepository,
  userRepository,
} from "@polyglot/adapter-db";
import { checkAndSend } from "@polyglot/adapter-notifications";
import { t, type WebPushSender } from "@polyglot/core";
import { afterEach, describe, expect, it } from "vitest";
import { buildNotificationScheduling } from "../../notifications/notification.wiring.js";
import { arrangeNotifiableUser, DELIVERY_TEST_SLOT_UTC } from "../../test-helpers/integration/arrange.js";
import { createBotHarness } from "../../test-helpers/integration/bot-harness.js";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";

const SITE = "https://site.example";
const seeded: number[] = [];

afterEach(async () => {
  await Promise.all(seeded.splice(0).map((id) => notificationRepository.disableNotifications(id)));
});

async function arrange({
  audience = "tester",
  byPath = true,
}: {
  audience?: "tester" | "product";
  byPath?: boolean | null;
} = {}) {
  const harness = createBotHarness();
  const telegramId = uniqueTelegramId();
  const { userId, headword } = await arrangeNotifiableUser(telegramId);
  seeded.push(userId);
  await userRepository.updateAudienceGroup(userId, audience);
  if (byPath !== null) await userRepository.setLearnsByPath(userId, byPath);
  await placementRepository.add({ userId, lang: "cs", from: null, to: "A1", answers: "new", missed: [] });

  const pushed: Array<{ title: string; body: string; url: string }> = [];
  const webPushSender: WebPushSender = {
    async send(_subscription, payload) {
      pushed.push(JSON.parse(payload));
      return "ok";
    },
  };
  const { sendFn, deps } = await buildNotificationScheduling(harness.bot.api, {
    generateObject: async () => {
      throw new Error("NO_LIVE_AI_IN_TESTS");
    },
    webPushSender,
    studyCall: { featureAccess: harness.services.featureAccess, webAppOrigin: SITE },
  });
  /** One slot of this learner alone: the lane's other files keep subscribers of their own in it. */
  const slot = async () => {
    harness.reset();
    await checkAndSend(sendFn, {
      ...deps,
      now: () => DELIVERY_TEST_SLOT_UTC,
      getUsersForWindow: async (hour, minute) =>
        (await deps.getUsersForWindow(hour, minute)).filter((user) => user.userId === userId),
    });
    return harness.sent.filter(
      ({ method, payload }) => method === "sendMessage" && Number(payload.chat_id) === telegramId,
    );
  };
  const journal = async () =>
    (await notificationDeliveryRepository.list({ page: 1, limit: 10, userId })).deliveries.map(({ kind }) => kind);
  return { userId, headword, slot, journal, pushed };
}

describe("the call to study (integration)", () => {
  it("takes the place of the word once a day, with a link to the plan", async () => {
    const { slot, journal, headword } = await arrange();

    const [call, ...rest] = await slot();
    expect(rest).toEqual([]);
    const text = String(call?.payload.text);
    expect(text).toContain(t("studyCallTitle", "en"));
    expect(text).toContain(t("web.path.task.learn", "en", { count: 0, target: 5 }));
    expect(JSON.stringify(call?.payload.reply_markup)).toContain(`${SITE}/path/?lang=cs`);
    expect(await journal()).toEqual(["study_call"]);

    const [word] = await slot();
    expect(String(word?.payload.text)).toContain(headword);
    expect(await journal()).toEqual(["word_card", "study_call"]);
  });

  it("is a push that opens the plan on the website's channel", async () => {
    const { userId, slot, journal, pushed } = await arrange();
    const endpoint = `https://fcm.googleapis.com/fcm/send/study-${userId}`;
    await pushSubscriptionRepository.upsert({ userId, endpoint, keys: { p256dh: "p", auth: "a" } });
    await notificationRepository.updatePrefs(userId, { notificationChannel: "web" });

    expect(await slot()).toEqual([]);
    expect(pushed).toEqual([expect.objectContaining({ title: t("studyCallTitle", "en"), url: "/path/?lang=cs" })]);
    expect(await journal()).toEqual(["study_call"]);
  });

  it.each([
    ["studies without the Ascent", { byPath: false }],
    ["has no access to it", { audience: "product" }],
  ] as const)("leaves the word to whoever %s", async (_, who) => {
    const { slot, journal, headword } = await arrange(who);
    const [word] = await slot();
    expect(String(word?.payload.text)).toContain(headword);
    expect(await journal()).toEqual(["word_card"]);
  });

  it("calls to a short route whoever does not have the Ascent", async () => {
    const { userId, slot, journal } = await arrange({ audience: "product" });
    const shortFrom = new Date().toISOString().slice(0, 10);
    await learningPathRepository.save(userId, "cs", { shortDays: 7, shortFrom });
    const [call] = await slot();
    expect(String(call?.payload.text)).toContain(t("studyCallTitle", "en"));
    expect(await journal()).toEqual(["study_call"]);
  });

  it("leaves the word to whoever has neither chosen the Ascent nor set out on it", async () => {
    const { userId, slot, journal } = await arrange({ byPath: null });
    expect(await learningPathRepository.list(userId)).toEqual([]);
    await slot();
    expect(await journal()).toEqual(["word_card"]);
  });
});
