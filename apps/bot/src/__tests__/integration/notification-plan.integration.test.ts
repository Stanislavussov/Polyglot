/**
 * "Time to study" — e2e (scheduler → plan of the day → delivery, real Postgres, fake `fetch`).
 *
 * @business Who learns by the Ascent is reminded once a day, at the first of their own times, of what is left of today's
 * plan, with a link to it, in Telegram or on the installed site. Everybody else, and whoever has done the day, gets the
 * word they always got: the reminder takes the place of a message and never adds one.
 *
 * **Its own UTC slot (18:00).** `checkAndSend` scans the whole table: 08:00, 11:00, 13:00, 15:00, 17:00 and 21:00 belong to
 * other files, 19:00 is the default everybody else may have.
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
import type { GenerateObjectFn } from "@polyglot/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildNotificationScheduling } from "../../notifications/notification.wiring.js";
import { arrangeNotifiableUser } from "../../test-helpers/integration/arrange.js";
import { createBotHarness } from "../../test-helpers/integration/bot-harness.js";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";

const SLOT_UTC = { hour: 18, minute: 0 } as const;
const SLOT_TIME = "18:00";
const ORIGIN = "https://polyglot.example";
const noLiveAi: GenerateObjectFn = async () => {
  throw new Error("NO_LIVE_AI_IN_TESTS");
};

const seeded: number[] = [];
afterEach(async () => {
  await Promise.all(seeded.splice(0).map((id) => notificationRepository.disableNotifications(id)));
});

async function setUp({ webAppOrigin = ORIGIN }: { webAppOrigin?: string | null } = {}) {
  const harness = createBotHarness();
  const telegramId = uniqueTelegramId();
  const { userId } = await arrangeNotifiableUser(telegramId, { notificationTimes: [SLOT_TIME] });
  seeded.push(userId);
  await userRepository.updateAudienceGroup(userId, "tester");
  await userRepository.updateSettings(userId, {
    interfaceLang: "ru",
    nativeLang: "ru",
    learningLangs: ["en", "de"],
    lastSourceLang: null,
  });
  const pushed: { title: string; body: string; url: string }[] = [];
  const { sendFn, deps } = await buildNotificationScheduling(harness.bot.api, {
    generateObject: noLiveAi,
    ...(webAppOrigin ? { webAppOrigin } : {}),
    webPushSender: {
      send: async (_, payload) => {
        pushed.push(JSON.parse(payload));
        return "ok";
      },
    },
  });
  const slot = { ...deps, now: () => SLOT_UTC, pickPresetWord: async () => null, pickPackWord: async () => null };
  const day = new Date().toISOString().slice(0, 10);
  return {
    harness,
    userId,
    pushed,
    levelFound: (lang: string) =>
      placementRepository.add({ userId, lang, from: "A2", to: "B1", answers: "", missed: [] }),
    begun: (lang: string, patch: { practicedOn?: string; startedOn?: string } = { startedOn: day }) =>
      learningPathRepository.save(userId, lang, patch),
    tick: async (patch: Partial<typeof slot> = {}) => {
      const from = harness.sent.length;
      await checkAndSend(sendFn, { ...slot, ...patch });
      return harness.sent
        .slice(from)
        .filter(({ method, payload }) => method === "sendMessage" && Number(payload.chat_id) === telegramId)
        .map(({ payload }) => ({ text: String(payload.text), markup: JSON.stringify(payload.reply_markup) }));
    },
    journal: async () =>
      (await notificationDeliveryRepository.list({ page: 1, limit: 9, userId })).deliveries.map(({ kind }) => kind),
  };
}

describe("the reminder of the plan (integration)", () => {
  it("comes once a day instead of a word, with what is left and a link to the plan", async () => {
    const { userId, levelFound, begun, tick, journal } = await setUp();
    await levelFound("en");
    await begun("en");
    await userRepository.setLearningTopics(userId, ["R&D"]);

    const [first, ...more] = await tick();
    expect(more).toEqual([]);
    expect(first?.text).toContain("<b>Пора учиться</b>");
    expect(first?.text).toContain("• сохранить новые слова");
    expect(first?.text).toContain("• потренировать свой шаг");
    expect(first?.text).toContain("Тема дня: R&amp;D");
    expect(first?.markup).toContain(`"url":"${ORIGIN}/path/"`);
    expect(first?.markup).toContain("notif:settings");

    const [second] = await tick();
    expect(second?.text).not.toContain("Пора учиться");
    expect(await journal()).toEqual(["word_card", "plan_reminder"]);
  });

  it("comes to the installed site of whoever chose it", async () => {
    const { userId, levelFound, begun, tick, pushed } = await setUp();
    await levelFound("en");
    await begun("en");
    await pushSubscriptionRepository.upsert({
      userId,
      endpoint: `https://fcm.googleapis.com/fcm/send/plan-${userId}`,
      keys: { p256dh: "p", auth: "a" },
    });
    await notificationRepository.updatePrefs(userId, { notificationChannel: "web" });

    expect(await tick()).toEqual([]);
    expect(pushed).toHaveLength(1);
    expect(pushed[0]).toMatchObject({ title: "Пора учиться", url: "/path/" });
    expect(pushed[0]?.body).toContain("сохранить новые слова");
  });

  it.each([
    ["has not begun a plan", async ({ levelFound }) => levelFound("en")],
    ["does not know their level", async ({ begun }) => begun("en")],
    [
      "studies freely",
      async ({ userId, levelFound, begun }) => {
        await levelFound("en");
        await begun("en");
        await userRepository.setLearnsByPath(userId, false);
      },
    ],
    [
      "has no Ascent",
      async ({ userId, levelFound, begun }) => {
        await levelFound("en");
        await begun("en");
        await userRepository.updateAudienceGroup(userId, "product");
      },
    ],
  ] as [
    string,
    (at: Awaited<ReturnType<typeof setUp>>) => Promise<unknown>,
  ][])("leaves the word to a learner who %s", async (_, arrange) => {
    const at = await setUp();
    await arrange(at);
    const sent = await at.tick();
    expect(sent).toHaveLength(1);
    expect(sent[0]?.text).not.toContain("Пора учиться");
    expect(await at.journal()).toEqual(["word_card"]);
  });

  it("sends the word where there is no site to link to, and when the plan cannot be read", async () => {
    const nowhere = await setUp({ webAppOrigin: null });
    await nowhere.levelFound("en");
    await nowhere.begun("en");
    expect((await nowhere.tick())[0]?.text).not.toContain("Пора учиться");

    const broken = await setUp();
    const pickPlanReminder = vi.fn().mockRejectedValue(new Error("database"));
    expect(await broken.tick({ pickPlanReminder })).toHaveLength(1);
    expect(await broken.journal()).toEqual(["word_card"]);
  });
});
