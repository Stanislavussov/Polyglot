/**
 * Mentor mode with reply-thread context — grammY e2e integration test.
 *
 * Drives the full flow through the real dispatcher, DI container, and Postgres:
 * /mentor starts a thread, plain messages in mentor mode continue it (history
 * reaches the AI), a reply to an old mentor answer continues THAT thread even
 * from translate mode, and a reply to a non-mentor bot message still translates.
 * Free carries a daily taste of the mentor (Task 91); its limit refusal sells the
 * upgrade, while a paying learner is thanked instead. The feature gate is exercised
 * on a plan without mentor: /mentor is refused without touching the mode or the AI.
 *
 * What a mock-only test cannot pin down and this does: that the
 * (chat_id, telegram_message_id) → thread mapping survives the real send path
 * (the id the bot ACTUALLY got back from sendMessage is the one recorded), and
 * that the mode-router precedence leaves ordinary translation untouched.
 */
import {
  mentorMessageRepository,
  rateLimitPlanRepository,
  subscriptionRepository,
  userRepository,
} from "@polyglot/adapter-db";
import { t } from "@polyglot/core";
import { afterAll, describe, expect, it, vi } from "vitest";
import { arrangeClosedPlan, arrangeOnboardedTranslator } from "../../test-helpers/integration/arrange.js";
import {
  type BotHarness,
  type CapturedCall,
  callbackQueryUpdate,
  createBotHarness,
  messageUpdate,
} from "../../test-helpers/integration/bot-harness.js";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { deterministicTranslateAi } from "../../test-helpers/integration/translate-ai-mock.js";

type ChatMsg = { role: string; content: string };

const NO_MENTOR_PLAN = "it-thread-no-mentor";

afterAll(async () => {
  await rateLimitPlanRepository.delete(NO_MENTOR_PLAN);
});

function arrangeHarness() {
  const generateChat = vi.fn().mockResolvedValue("Present Perfect links a past event to now.");
  const harness = createBotHarness({ ai: { ...deterministicTranslateAi(), generateChat } });
  return { harness, generateChat };
}

const sends = (harness: BotHarness): CapturedCall[] => harness.sent.filter((call) => call.method === "sendMessage");

function buttonsOf(call: CapturedCall | undefined): Array<string | undefined> {
  const markup = call?.payload.reply_markup as
    | { inline_keyboard?: Array<Array<{ callback_data?: string }>> }
    | undefined;
  return (markup?.inline_keyboard ?? []).flat().map((button) => button.callback_data);
}

/** The captured sendMessage call whose text is the given mentor answer, with its assigned message id. */
function answerMessageId(harness: BotHarness, text: string): number {
  const call = sends(harness).find((candidate) => candidate.payload.text === text);
  if (call?.messageId === undefined) throw new Error(`no sendMessage captured with text: ${text}`);
  return call.messageId;
}

describe("mentor mode with reply threads (integration)", () => {
  it("runs a mentor conversation, persists the thread, and continues it via reply from translate mode", async () => {
    const telegramId = uniqueTelegramId();
    const userId = await arrangeOnboardedTranslator(telegramId, { plan: "plus" });
    const { harness, generateChat } = arrangeHarness();

    await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "/mentor" }));
    await harness.dispatch(
      messageUpdate({ chatId: telegramId, fromId: telegramId, text: "how does Present Perfect work?", messageId: 11 }),
    );

    // The turn ran on the admin-managed mentor model (settings blob default),
    // not the registry default the translate pipeline resolves to.
    expect(generateChat.mock.calls[0][1]).toBe("google/gemini-3.7-flash");

    // The answer reached the user and both turn rows share one thread, the
    // assistant row keyed by the REAL message id the harness assigned to the send.
    const answerId = answerMessageId(harness, "Present Perfect links a past event to now.");
    const threadId = await mentorMessageRepository.findThreadByMessage(telegramId, answerId);
    expect(threadId).not.toBeNull();
    expect(await mentorMessageRepository.getRecentMessages(threadId as string, 10)).toEqual([
      { role: "user", content: "how does Present Perfect work?" },
      { role: "assistant", content: "Present Perfect links a past event to now." },
    ]);

    // A second plain message in mentor mode continues the same thread: the AI
    // fake sees the first turn as history.
    generateChat.mockResolvedValueOnce("With since/for it marks duration.");
    await harness.dispatch(
      messageUpdate({ chatId: telegramId, fromId: telegramId, text: "and with since/for?", messageId: 12 }),
    );
    const secondCallMessages = generateChat.mock.calls[1][0] as ChatMsg[];
    expect(secondCallMessages.map((message) => message.content)).toContain("how does Present Perfect work?");
    expect(secondCallMessages.at(-1)).toEqual({ role: "user", content: "and with since/for?" });

    // Leave mentor mode; a plain word goes to translation again.
    await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "/translate" }));
    const settings = await userRepository.getSettings(userId);
    expect(settings?.activeMode).toBe("translate");

    // A reply to the OLD mentor answer continues that thread — mode stays translate.
    generateChat.mockResolvedValueOnce("In questions the auxiliary moves first.");
    await harness.dispatch(
      messageUpdate({
        chatId: telegramId,
        fromId: telegramId,
        text: "and in questions?",
        messageId: 13,
        replyToMessageId: answerId,
      }),
    );
    const replyCallMessages = generateChat.mock.calls[2][0] as ChatMsg[];
    expect(replyCallMessages.map((message) => message.content)).toContain("how does Present Perfect work?");
    expect(replyCallMessages.at(-1)).toEqual({ role: "user", content: "and in questions?" });
    expect((await userRepository.getSettings(userId))?.activeMode).toBe("translate");
    // The reply-continuation turn was persisted into the same thread.
    expect((await mentorMessageRepository.getRecentMessages(threadId as string, 10)).length).toBe(6);
  });

  it("carries the learner's stored CEFR level for each learning language into the system prompt", async () => {
    const telegramId = uniqueTelegramId();
    const userId = await arrangeOnboardedTranslator(telegramId, { plan: "plus", learningLangs: ["cs", "de"] });
    await userRepository.setLanguageLevel(userId, "cs", "C1");
    const { harness, generateChat } = arrangeHarness();

    await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "/mentor" }));
    await harness.dispatch(
      messageUpdate({ chatId: telegramId, fromId: telegramId, text: "how do I use se?", messageId: 41 }),
    );

    const systemPrompt = (generateChat.mock.calls[0][0] as ChatMsg[])[0].content;
    expect(systemPrompt).toContain("cs (C1)");
    // No level was ever chosen for German, so the prompt must not invent one.
    expect(systemPrompt).not.toMatch(/de \(/);
  });

  it("a reply to a non-mentor bot message falls through to translation", async () => {
    const telegramId = uniqueTelegramId();
    await arrangeOnboardedTranslator(telegramId, { plan: "plus" });
    const { harness, generateChat } = arrangeHarness();

    // The bot's /translate confirmation is a real bot message with no mentor row.
    await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "/translate" }));
    const confirmation = sends(harness).at(-1);
    expect(confirmation?.messageId).toBeDefined();

    await harness.dispatch(
      messageUpdate({
        chatId: telegramId,
        fromId: telegramId,
        text: "hello",
        messageId: 21,
        replyToMessageId: confirmation?.messageId,
      }),
    );

    // Translation ran (the deterministic translate AI produced a card); the chat AI did not.
    expect(generateChat).not.toHaveBeenCalled();
    expect(
      harness.sent.some((call) => call.method === "editMessageText" || call.method === "editMessageReplyMarkup"),
    ).toBe(true);
  });

  it("a second /mentor starts a fresh thread", async () => {
    const telegramId = uniqueTelegramId();
    await arrangeOnboardedTranslator(telegramId, { plan: "plus" });
    const { harness, generateChat } = arrangeHarness();

    await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "/mentor" }));
    generateChat.mockResolvedValueOnce("First thread answer.");
    await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "topic one", messageId: 31 }));
    const firstAnswerId = answerMessageId(harness, "First thread answer.");
    const firstThread = await mentorMessageRepository.findThreadByMessage(telegramId, firstAnswerId);

    await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "/mentor" }));
    generateChat.mockResolvedValueOnce("Second thread answer.");
    await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "topic two", messageId: 32 }));
    const secondAnswerId = answerMessageId(harness, "Second thread answer.");
    const secondThread = await mentorMessageRepository.findThreadByMessage(telegramId, secondAnswerId);

    expect(firstThread).not.toBeNull();
    expect(secondThread).not.toBeNull();
    expect(secondThread).not.toBe(firstThread);
    // The fresh thread's AI call carried no history from the first one.
    const secondCallMessages = generateChat.mock.calls[1][0] as ChatMsg[];
    expect(secondCallMessages.map((message) => message.content)).not.toContain("topic one");
  });

  it("mentor answers carry new-topic/exit buttons; exit switches to translate, new topic starts a fresh thread", async () => {
    const telegramId = uniqueTelegramId();
    const userId = await arrangeOnboardedTranslator(telegramId, { plan: "plus" });
    const { harness, generateChat } = arrangeHarness();

    await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "/mentor" }));
    generateChat.mockResolvedValueOnce("Topic one answer.");
    await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "topic one", messageId: 61 }));

    // The answer carries both buttons.
    const answer = sends(harness).find((call) => call.payload.text === "Topic one answer.");
    const markup = answer?.payload.reply_markup as
      | { inline_keyboard?: Array<Array<{ callback_data?: string }>> }
      | undefined;
    const buttons = (markup?.inline_keyboard ?? []).flat().map((button) => button.callback_data);
    expect(buttons).toEqual(["mentor:new", "mentor:exit"]);

    // 🆕 New topic → still mentor mode, but the next turn opens a DIFFERENT thread.
    await harness.dispatch(
      callbackQueryUpdate({
        chatId: telegramId,
        fromId: telegramId,
        messageId: answer?.messageId ?? 0,
        data: "mentor:new",
      }),
    );
    expect((await userRepository.getSettings(userId))?.activeMode).toBe("mentor");
    generateChat.mockResolvedValueOnce("Topic two answer.");
    await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "topic two", messageId: 62 }));
    const firstThread = await mentorMessageRepository.findThreadByMessage(
      telegramId,
      answerMessageId(harness, "Topic one answer."),
    );
    const secondThread = await mentorMessageRepository.findThreadByMessage(
      telegramId,
      answerMessageId(harness, "Topic two answer."),
    );
    expect(secondThread).not.toBe(firstThread);
    // The fresh thread's AI call carried no history from topic one.
    const secondCallMessages = generateChat.mock.calls[1][0] as ChatMsg[];
    expect(secondCallMessages.map((message) => message.content)).not.toContain("topic one");

    // ↩️ Exit → translate mode; the next plain word is translated, not mentored.
    const secondAnswer = sends(harness).find((call) => call.payload.text === "Topic two answer.");
    await harness.dispatch(
      callbackQueryUpdate({
        chatId: telegramId,
        fromId: telegramId,
        messageId: secondAnswer?.messageId ?? 0,
        data: "mentor:exit",
      }),
    );
    expect((await userRepository.getSettings(userId))?.activeMode).toBe("translate");
    const chatCallsBefore = generateChat.mock.calls.length;
    await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "hello", messageId: 63 }));
    expect(generateChat.mock.calls.length).toBe(chatCallsBefore);
  });

  it("gives a free learner a daily taste of the mentor, then offers the upgrade", async () => {
    // Arrange: the seeded free plan carries mentor with 3 turns a day (Task 91).
    const telegramId = uniqueTelegramId();
    await arrangeOnboardedTranslator(telegramId);
    const { harness, generateChat } = arrangeHarness();

    // Act: three turns are answered…
    await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "/mentor" }));
    for (const messageId of [51, 52, 53]) {
      await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "why?", messageId }));
    }
    expect(generateChat).toHaveBeenCalledTimes(3);

    // …the fourth is refused before any AI call, with the fact, the upgrade tail and the CTA.
    await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "why?", messageId: 54 }));
    expect(generateChat).toHaveBeenCalledTimes(3);
    const refusal = String(sends(harness).at(-1)?.payload.text);
    expect(refusal).toContain(t("web.limit.fact.mentor", "en", { time: "" }).split(" — ")[0]);
    expect(refusal).toContain(t("web.limit.tail.upgrade", "en"));
    expect(buttonsOf(sends(harness).at(-1))).toContain("plan:upgrade");
  });

  it("thanks a paying learner at the limit and only offers to compare plans", async () => {
    // Arrange: a bought Plus, capped at one turn a day; Pro on sale lifts the cap.
    const telegramId = uniqueTelegramId();
    const userId = await arrangeOnboardedTranslator(telegramId, { plan: "plus" });
    await subscriptionRepository.create({
      userId,
      plan: "plus",
      currentPeriodEnd: new Date(Date.now() + 7 * 86_400_000),
      provider: "mock",
      externalId: null,
    });
    const generateChat = vi.fn().mockResolvedValue("Allowed answer.");
    const harness = createBotHarness({
      ai: { ...deterministicTranslateAi(), generateChat },
      settings: {
        getPlanLimit: vi.fn().mockResolvedValue({
          name: "plus",
          label: "Plus",
          translationLimit: null,
          aiCreditsPerDay: null,
          creditCost: 1,
          videoLimit: 20,
          videoWindow: "monthly",
          mentorDailyLimit: 1,
          priceUsdCents: 500,
          isActive: true,
          isDefault: false,
        }),
      },
    });

    // Act
    await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "/mentor" }));
    await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "first", messageId: 51 }));
    await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "second", messageId: 52 }));

    // Assert: no AI call for the refused turn, a thank-you instead of a sales pitch.
    expect(generateChat).toHaveBeenCalledTimes(1);
    const refusal = sends(harness).at(-1);
    expect(String(refusal?.payload.text)).toContain(t("web.limit.tail.gentle", "en"));
    expect(String(refusal?.payload.text)).not.toContain(t("web.limit.tail.upgrade", "en"));
    expect(buttonsOf(refusal)).toEqual(["plan:upgrade"]);
  });

  it("refuses /mentor on a plan without it, without touching the mode, and gates the reply path too", async () => {
    await arrangeClosedPlan(NO_MENTOR_PLAN);
    const telegramId = uniqueTelegramId();
    const userId = await arrangeOnboardedTranslator(telegramId, { plan: NO_MENTOR_PLAN });
    const { harness, generateChat } = arrangeHarness();

    await harness.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "/mentor" }));

    // Refused: upgrade screen with buy buttons, mode untouched, no AI call.
    const lastSend = sends(harness).at(-1);
    const markup = lastSend?.payload.reply_markup as
      | { inline_keyboard?: Array<Array<{ callback_data?: string }>> }
      | undefined;
    const buttons = (markup?.inline_keyboard ?? []).flat().map((button) => button.callback_data);
    expect(buttons.some((data) => typeof data === "string" && data.startsWith("plan:buy:"))).toBe(true);
    expect((await userRepository.getSettings(userId))?.activeMode).toBe("translate");
    expect(generateChat).not.toHaveBeenCalled();

    // A user replying to a mentor answer from an earlier plan is gated on the turn.
    const threadId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    await mentorMessageRepository.record({
      userId,
      chatId: telegramId,
      threadId,
      role: "assistant",
      content: "an old paid-era answer",
      telegramMessageId: 900_001,
    });
    await harness.dispatch(
      messageUpdate({
        chatId: telegramId,
        fromId: telegramId,
        text: "continue please",
        messageId: 41,
        replyToMessageId: 900_001,
      }),
    );
    expect(generateChat).not.toHaveBeenCalled();
    // Nothing was appended to the thread.
    expect((await mentorMessageRepository.getRecentMessages(threadId, 10)).length).toBe(1);
  });
});
