/**
 * The level test in the bot (Task 100) — grammY e2e integration test:
 *  - the learning hub offers it only to whom the Path is open, now testers and the admin; a leftover button does nothing for others;
 *  - several languages are chosen from, a question is edited in place, and the last answer stores one result;
 *  - a button pressed again stores nothing more; "I'm just starting" skips the test.
 */
import { botSessionRepository, placementRepository, userRepository } from "@polyglot/adapter-db";
import { t } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { arrangeOnboardedTranslator } from "../../test-helpers/integration/arrange.js";
import {
  type CapturedCall,
  callbackQueryUpdate,
  createBotHarness,
  messageUpdate,
} from "../../test-helpers/integration/bot-harness.js";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import type { SessionData } from "../../types.js";

interface Button {
  text: string;
  callback_data?: string;
}

const last = (sent: CapturedCall[], method: string) => sent.filter((call) => call.method === method).at(-1);
const textOf = (call: CapturedCall | undefined) => String(call?.payload.text ?? "");
const dataOf = (call: CapturedCall | undefined) =>
  ((call?.payload.reply_markup as { inline_keyboard?: Button[][] } | undefined)?.inline_keyboard ?? [])
    .flat()
    .map((button) => button.callback_data);

async function setUp(audience: "admin" | "tester" | "product", learningLangs: string[]) {
  const harness = createBotHarness();
  const id = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(id, { learningLangs });
  await userRepository.updateAudienceGroup(userId, audience);
  const tap = async (data: string) => {
    harness.reset();
    await harness.dispatch(callbackQueryUpdate({ chatId: id, fromId: id, messageId: 1, data }));
  };
  const say = (text: string) => harness.dispatch(messageUpdate({ chatId: id, fromId: id, text }));
  const mode = async () => ((await botSessionRepository.get(String(id)))?.data as SessionData | undefined)?.activeMode;
  return { harness, userId, tap, say, mode };
}

describe("level test", () => {
  it("is not offered to a learner, and an old button does nothing", async () => {
    const { harness, userId, tap, say } = await setUp("product", ["en"]);
    await say("/learn");
    expect(dataOf(last(harness.sent, "sendMessage"))).not.toContain("lrn:level");

    for (const data of ["lrn:level", "lvt:en:new"]) {
      await tap(data);
      expect(harness.sent.map((call) => call.method)).toEqual(["answerCallbackQuery"]);
    }
    expect(await placementRepository.latest(userId)).toEqual([]);
  });

  it.each(["tester", "admin"] as const)("goes from the hub to a stored result for a %s", async (audience) => {
    const { harness, userId, tap, say, mode } = await setUp(audience, ["en", "de"]);
    await say("/learn");
    expect(dataOf(last(harness.sent, "sendMessage"))).toContain("lrn:level");

    await tap("lrn:level");
    expect(dataOf(last(harness.sent, "sendMessage"))).toEqual(["lvt:en", "lvt:de"]);

    await tap("lvt:en");
    expect(textOf(last(harness.sent, "editMessageText"))).toContain(t("web.path.level.intro", "en"));
    expect(dataOf(last(harness.sent, "editMessageText"))).toEqual(["lvt:en:", "lvt:en:new"]);

    await tap("lvt:en:");
    for (let answers = ""; answers.length < 12; answers += "x") {
      const question = last(harness.sent, "editMessageText");
      expect(textOf(question)).toContain("___");
      expect(dataOf(question)).toEqual(["0", "1", "2", "x"].map((answer) => `lvt:en:${answers}${answer}`));
      await tap(`lvt:en:${answers}x`);
    }
    expect(textOf(last(harness.sent, "editMessageText"))).toContain(t("placementStart", "en"));
    const [stored] = await placementRepository.latest(userId);
    expect(stored).toMatchObject({ lang: "en", from: null, to: "A1", answers: "xxxxxxxxxxxx" });

    await tap("lvt:en:xxxxxxxxxxxx");
    expect(textOf(last(harness.sent, "editMessageText"))).toContain(t("placementStart", "en"));
    expect(await placementRepository.latest(userId)).toEqual([stored]);
    expect(await mode()).toBe("translate");
  });

  it("opens the only language at once and lets a beginner skip the test", async () => {
    const { harness, userId, tap, mode } = await setUp("admin", ["en"]);
    await tap("lrn:level");
    expect(dataOf(last(harness.sent, "sendMessage"))).toEqual(["lvt:en:", "lvt:en:new"]);

    await tap("lvt:en:new");
    expect(textOf(last(harness.sent, "editMessageText"))).toContain(t("placementStart", "en"));
    expect(await placementRepository.latest(userId)).toMatchObject([{ from: null, to: "A1", answers: "new" }]);
    expect(await mode()).toBe("translate");
  });

  it("does nothing for a language no longer learned, or a button it cannot read", async () => {
    const { harness, userId, tap } = await setUp("admin", ["en"]);
    for (const data of ["lvt:de:new", "lvt:en:777"]) {
      await tap(data);
      expect(harness.sent.map((call) => call.method)).toEqual(["answerCallbackQuery"]);
    }
    expect(await placementRepository.latest(userId)).toEqual([]);
  });
});
