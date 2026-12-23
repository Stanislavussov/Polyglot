/**
 * Live conversation in the bot (Task 90) — grammY e2e integration test.
 *
 * Calls run on the web; the bot is where a linked learner meets their results. Driven through
 * the real dispatcher against real Postgres:
 *
 *  - the learn hub offers the web call and "Fix my mistakes" only to a learner with the
 *    feature, and a leftover button does nothing for one without it;
 *  - a due mistake comes up as a card, the answer is revealed in place, and "I knew it" moves
 *    it along its schedule — a second tap on the same card counts for nothing;
 *  - a finished call's review reaches Telegram once, and its button starts practice on the
 *    call's own mistake.
 */
import {
  botSessionRepository,
  conversationRepository,
  getLang,
  learningMistakeRepository,
  userRepository,
  vocabularyRepository,
} from "@polyglot/adapter-db";
import { t } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { deliverTalkReviews } from "../../conversation/talk-review.wiring.js";
import { arrangeOnboardedTranslator } from "../../test-helpers/integration/arrange.js";
import {
  type CapturedCall,
  callbackQueryUpdate,
  createBotHarness,
  messageUpdate,
} from "../../test-helpers/integration/bot-harness.js";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import type { SessionData } from "../../types.js";

const ORIGIN = "https://app.example.test";

interface Button {
  text: string;
  callback_data?: string;
  url?: string;
}

function buttonsOf(call: CapturedCall | undefined): Button[] {
  const markup = call?.payload.reply_markup as { inline_keyboard?: Button[][] } | undefined;
  return (markup?.inline_keyboard ?? []).flat();
}

function lastCall(sent: CapturedCall[], method: string): CapturedCall | undefined {
  return sent.filter((call) => call.method === method).at(-1);
}

function textOf(call: CapturedCall | undefined): string {
  return String(call?.payload.text ?? "");
}

function alertOf(sent: CapturedCall[]): string {
  return String(lastCall(sent, "answerCallbackQuery")?.payload.text ?? "");
}

async function arrangeTester(telegramId: number): Promise<number> {
  const userId = await arrangeOnboardedTranslator(telegramId, { learningLangs: ["en"] });
  await userRepository.updateAudienceGroup(userId, "tester");
  return userId;
}

async function arrangeAdmin(telegramId: number): Promise<number> {
  const userId = await arrangeOnboardedTranslator(telegramId, { learningLangs: ["en"] });
  await userRepository.updateAudienceGroup(userId, "admin");
  return userId;
}

async function arrangeMistake(userId: number, sessionId: string | null = null) {
  const [mistake] = await learningMistakeRepository.addMany([
    {
      userId,
      source: sessionId ? "conversation" : "grammar_check",
      sessionId,
      turnId: null,
      lang: "en",
      context: "Yesterday I go to the cinema.",
      fragment: "go",
      correction: "went",
      category: "tense",
      explanation: "Past events take the past tense.",
      example: "Yesterday I went home early.",
    },
  ]);
  if (!mistake) throw new Error("mistake insert returned nothing");
  return mistake;
}

describe("learn hub", () => {
  it("offers the call and mistake practice only to a learner with live conversation", async () => {
    // Arrange
    const harness = createBotHarness({ webAppOrigin: ORIGIN });
    const regularId = uniqueTelegramId();
    await arrangeOnboardedTranslator(regularId);
    const testerId = uniqueTelegramId();
    await arrangeTester(testerId);

    // Act — a learner without the feature
    await harness.dispatch(messageUpdate({ chatId: regularId, fromId: regularId, text: "/learn" }));

    // Assert
    const regularHub = buttonsOf(lastCall(harness.sent, "sendMessage"));
    expect(regularHub.map((b) => b.callback_data)).toContain("lrn:cards");
    expect(regularHub.map((b) => b.callback_data)).not.toContain("lrn:mistakes");
    expect(regularHub.some((b) => b.url)).toBe(false);

    // Act — a tester
    harness.reset();
    await harness.dispatch(messageUpdate({ chatId: testerId, fromId: testerId, text: "/learn" }));

    // Assert
    const testerHub = buttonsOf(lastCall(harness.sent, "sendMessage"));
    expect(testerHub.map((b) => b.callback_data)).toContain("lrn:mistakes");
    expect(testerHub.some((b) => b.url)).toBe(false);

    // Act — the admin, the only one who still has the call
    harness.reset();
    const adminId = uniqueTelegramId();
    await arrangeAdmin(adminId);
    await harness.dispatch(messageUpdate({ chatId: adminId, fromId: adminId, text: "/learn" }));

    // Assert
    const adminHub = buttonsOf(lastCall(harness.sent, "sendMessage"));
    expect(adminHub.find((b) => b.url)?.url).toBe(`${ORIGIN}/learn/talk/`);

    // Act — the mistakes button tapped by someone without the feature (a hub from before access changed)
    harness.reset();
    await harness.dispatch(
      callbackQueryUpdate({ chatId: regularId, fromId: regularId, messageId: 1, data: "lrn:mistakes" }),
    );

    // Assert — acknowledged, nothing shown, the session left as it was
    expect(harness.sent.map((c) => c.method)).toEqual(["answerCallbackQuery"]);
    const session = (await botSessionRepository.get(String(regularId)))?.data as SessionData | undefined;
    expect(session?.activeMode).toBe("translate");
  });

  it("leaves the call out when the bot knows no web origin", async () => {
    // Arrange
    const harness = createBotHarness();
    const id = uniqueTelegramId();
    await arrangeAdmin(id);

    // Act
    await harness.dispatch(messageUpdate({ chatId: id, fromId: id, text: "/learn" }));

    // Assert — mistakes are in the bot, the call is not reachable
    const hub = buttonsOf(lastCall(harness.sent, "sendMessage"));
    expect(hub.map((b) => b.callback_data)).toContain("lrn:mistakes");
    expect(hub.some((b) => b.url)).toBe(false);
  });
});

describe("fix the phrase", () => {
  it("shows a due mistake, reveals the fix, and counts one answer per card", async () => {
    // Arrange
    const harness = createBotHarness();
    const id = uniqueTelegramId();
    const userId = await arrangeTester(id);
    const mistake = await arrangeMistake(userId);

    // Act — open practice from the hub
    await harness.dispatch(callbackQueryUpdate({ chatId: id, fromId: id, messageId: 1, data: "lrn:mistakes" }));

    // Assert — the learner's own sentence, the answer still hidden
    const card = lastCall(harness.sent, "sendMessage");
    expect(textOf(card)).toContain("Yesterday I <u>go</u> to the cinema.");
    expect(textOf(card)).not.toContain("went");
    expect(buttonsOf(card).map((b) => b.callback_data)).toEqual([`mst:show:${mistake.id}`]);
    const cardId = card?.messageId ?? 0;

    // Act — reveal
    harness.reset();
    await harness.dispatch(
      callbackQueryUpdate({ chatId: id, fromId: id, messageId: cardId, data: `mst:show:${mistake.id}` }),
    );

    // Assert — the same message now carries the fix and the two answers
    const revealed = lastCall(harness.sent, "editMessageText");
    expect(textOf(revealed)).toContain("went");
    expect(textOf(revealed)).toContain("Past events take the past tense.");
    expect(buttonsOf(revealed).map((b) => b.callback_data)).toEqual([
      `mst:ans:${mistake.id}:1`,
      `mst:ans:${mistake.id}:0`,
    ]);

    // Act — "I knew it"
    harness.reset();
    await harness.dispatch(
      callbackQueryUpdate({ chatId: id, fromId: id, messageId: cardId, data: `mst:ans:${mistake.id}:1` }),
    );

    // Assert — reply: the verdict in place, then the queue is empty
    expect(textOf(lastCall(harness.sent, "editMessageText"))).toContain(
      t("mistakeStreak", "en", { streak: 1, total: 3 }),
    );
    expect(textOf(lastCall(harness.sent, "sendMessage"))).toBe(t("mistakesDone", "en"));
    // Assert — DB: one right answer, next review in the future
    const afterFirst = await learningMistakeRepository.get(mistake.id, userId);
    expect(afterFirst?.streak).toBe(1);
    expect(afterFirst?.dueDate.getTime()).toBeGreaterThan(Date.now());
    expect(afterFirst?.resolvedAt).toBeNull();
    // Assert — session untouched: practice is stateless, the learner stays in their mode
    const session = (await botSessionRepository.get(String(id)))?.data as SessionData | undefined;
    expect(session?.activeMode).toBe("translate");

    // Act — the same answer tapped again
    harness.reset();
    await harness.dispatch(
      callbackQueryUpdate({ chatId: id, fromId: id, messageId: cardId, data: `mst:ans:${mistake.id}:1` }),
    );

    // Assert — refused, nothing counted
    expect(alertOf(harness.sent)).toBe(t("mistakeGone", "en"));
    expect((await learningMistakeRepository.get(mistake.id, userId))?.streak).toBe(1);
  });

  it("says there is nothing to practise when no mistake is due", async () => {
    // Arrange
    const harness = createBotHarness();
    const id = uniqueTelegramId();
    await arrangeTester(id);

    // Act
    await harness.dispatch(callbackQueryUpdate({ chatId: id, fromId: id, messageId: 1, data: "lrn:mistakes" }));

    // Assert
    expect(textOf(lastCall(harness.sent, "sendMessage"))).toBe(t("mistakesNoneDue", "en"));
  });

  it("refuses another learner's card", async () => {
    // Arrange
    const harness = createBotHarness();
    const ownerId = uniqueTelegramId();
    const mistake = await arrangeMistake(await arrangeTester(ownerId));
    const otherId = uniqueTelegramId();
    await arrangeTester(otherId);

    // Act
    await harness.dispatch(
      callbackQueryUpdate({ chatId: otherId, fromId: otherId, messageId: 1, data: `mst:ans:${mistake.id}:1` }),
    );

    // Assert
    expect(alertOf(harness.sent)).toBe(t("mistakeGone", "en"));
    expect(harness.sent.some((c) => c.method === "editMessageText")).toBe(false);
  });
});

describe("daily review", () => {
  it("offers due mistakes when the word deck is finished", async () => {
    // Arrange — one due word and one due mistake
    const harness = createBotHarness();
    const id = uniqueTelegramId();
    const userId = await arrangeTester(id);
    const de = getLang("de");
    const en = getLang("en");
    if (!de || !en) throw new Error("language cache is not loaded");
    const entry = await vocabularyRepository.create(userId, {
      original: "Anker",
      sourceLangId: de.id,
      inputType: "word",
      unverified: false,
      translations: [{ targetLangId: en.id, text: "anchor", details: { synonyms: [], examples: [] } }],
    });
    const translationId = entry.translations[0]?.id ?? 0;
    await vocabularyRepository.updateSrsState(translationId, {
      easeFactor: 2.5,
      interval: 1,
      reviewCount: 1,
      dueDate: new Date("2020-01-01T00:00:00Z"),
    });
    await arrangeMistake(userId);

    // Act — open the deck, reveal the card, rate it
    await harness.dispatch(messageUpdate({ chatId: id, fromId: id, text: "/flashcard" }));
    await harness.dispatch(callbackQueryUpdate({ chatId: id, fromId: id, messageId: 900, data: "fc:reveal" }));
    harness.reset();
    await harness.dispatch(
      callbackQueryUpdate({ chatId: id, fromId: id, messageId: 900, data: `fc:rate:good:${translationId}` }),
    );

    // Assert — reply: the finish screen carries the way into the mistakes
    const finish = lastCall(harness.sent, "editMessageText");
    const practice = buttonsOf(finish).find((b) => b.callback_data === "mst:go");
    expect(practice?.text).toContain(`${t("learnBtnMistakes", "en")} (1)`);
    // Assert — session: the deck is over
    const session = (await botSessionRepository.get(String(id)))?.data as SessionData | undefined;
    expect(session?.cards).toBeUndefined();
    // Assert — DB: the mistake is untouched until it is practised
    const [due] = await learningMistakeRepository.listDue(userId, new Date(), 1);
    expect(due?.streak).toBe(0);
  });
});

describe("call review delivery", () => {
  /**
   * The sweep claims reviews across the whole table, so the lane's other reviewed calls may be
   * claimed alongside this one; draining until nothing is left keeps this test's call from
   * waiting behind them, and only messages to this test's chat are asserted.
   */
  async function drain(harness: ReturnType<typeof createBotHarness>): Promise<void> {
    for (let i = 0; i < 20; i++) {
      const { sent, skipped, failed } = await deliverTalkReviews({
        services: harness.services,
        api: harness.bot.api,
        webAppOrigin: ORIGIN,
        now: new Date(),
      });
      if (sent + skipped + failed === 0) return;
    }
  }

  it("sends a finished call's review once, and its button practises the call's mistakes", async () => {
    // Arrange
    const harness = createBotHarness();
    const id = uniqueTelegramId();
    const userId = await arrangeAdmin(id);
    const call = await conversationRepository.createSession({
      userId,
      lang: "en",
      topic: null,
      tone: null,
      voice: "eve",
    });
    await conversationRepository.appendTurn({
      sessionId: call.id,
      role: "user",
      text: "Yesterday I go to the cinema.",
    });
    const mistake = await arrangeMistake(userId, call.id);
    await conversationRepository.finish(call.id, {
      status: "reviewed",
      review: { summary: "We talked about films.", naturalPhrases: [], newWords: [] },
    });

    // Act — the scheduled sweep
    await drain(harness);

    // Assert — reply: one message to this learner with the summary, the fix and both buttons
    const toLearner = harness.sent.filter((c) => c.method === "sendMessage" && Number(c.payload.chat_id) === id);
    expect(toLearner).toHaveLength(1);
    expect(textOf(toLearner[0])).toContain("We talked about films.");
    expect(textOf(toLearner[0])).toContain("went");
    const buttons = buttonsOf(toLearner[0]);
    expect(buttons.map((b) => b.callback_data)).toContain("mst:go");
    expect(buttons.find((b) => b.url)?.url).toBe(`${ORIGIN}/learn/talk/?session=${call.id}`);
    // Act — the next sweep
    harness.reset();
    await drain(harness);

    // Assert — DB: claimed as sent, so the next sweep does not send it again
    expect(harness.sent.some((c) => Number(c.payload.chat_id) === id)).toBe(false);

    // Act — the learner taps "Practise mistakes"
    harness.reset();
    await harness.dispatch(
      callbackQueryUpdate({ chatId: id, fromId: id, messageId: toLearner[0]?.messageId ?? 1, data: "mst:go" }),
    );

    // Assert — the call's mistake comes up as a card; the session is untouched
    const card = lastCall(harness.sent, "sendMessage");
    expect(buttonsOf(card).map((b) => b.callback_data)).toEqual([`mst:show:${mistake.id}`]);
    const session = (await botSessionRepository.get(String(id)))?.data as SessionData | undefined;
    expect(session?.activeMode).toBe("translate");
  });

  it("sends nothing to a learner who never linked Telegram", async () => {
    // Arrange — a web-only learner: no Telegram id
    const harness = createBotHarness();
    const user = await userRepository.create({ username: "web-only" });
    await userRepository.updateAudienceGroup(user.id, "tester");
    const call = await conversationRepository.createSession({
      userId: user.id,
      lang: "en",
      topic: null,
      tone: null,
      voice: "eve",
    });
    await conversationRepository.finish(call.id, {
      status: "reviewed",
      review: { summary: "Web-only summary.", naturalPhrases: [], newWords: [] },
    });

    // Act
    await drain(harness);

    // Assert
    expect(harness.sent.some((c) => textOf(c).includes("Web-only summary."))).toBe(false);
  });
});
