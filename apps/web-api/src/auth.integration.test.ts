/**
 * AC 1 — Telegram Login on the web opens a session on the bot user's row, and
 * creates (not onboarded) a user the bot has never seen.
 */
import { getDb, userRepository } from "@polyglot/adapter-db";
import { loginStartPayload } from "@polyglot/core/login-link";
import { describe, expect, it } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { messageUpdate } from "../../bot/src/test-helpers/integration/bot-harness.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { createWebHarness, WEB_ORIGIN } from "./test-helpers/web-harness.js";

describe("web login (Telegram)", () => {
  it("opens a session on the user the bot already knows", async () => {
    const web = await createWebHarness();
    const telegramId = uniqueTelegramId();
    // The bot sees the user first: its auth middleware links the telegram identity.
    const userId = await arrangeOnboardedTranslator(telegramId);
    await web.bot.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "/help" }));

    const { cookie, status, body } = await web.login(telegramId);

    expect(status).toBe(200);
    expect(body).toMatchObject({ id: userId, onboarded: true });
    expect((await web.call(cookie, "GET", "/api/me")).body).toMatchObject({ id: userId });
  });

  it("creates a new, not-yet-onboarded user the bot then recognises", async () => {
    const web = await createWebHarness();
    const telegramId = uniqueTelegramId();

    const { body } = await web.login(telegramId);
    const webUserId = (body as { id: number }).id;

    expect(body).toMatchObject({ onboarded: false });
    const user = await userRepository.findById(webUserId);
    expect(user?.onboarded).toBe(false);
    // Same row for the bot: its middleware resolves the identity the web linked.
    await web.bot.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "/start" }));
    const resolved = await web.bot.services.identityRepository.resolveUserId("telegram", String(telegramId));
    expect(resolved).toBe(webUserId);
  });

  it.each([
    { who: "a brand-new person", onboarded: false },
    { who: "a bot user", onboarded: true },
  ])("answers the login page's bot link with a sign-in button for $who", async ({ onboarded }) => {
    const web = await createWebHarness({ webAppOrigin: "https://learn.test" });
    const telegramId = uniqueTelegramId();
    if (onboarded) await arrangeOnboardedTranslator(telegramId);
    const { botLoginUrl } = (await web.call("", "GET", "/api/auth/config")).body as { botLoginUrl: string };
    const payload = new URL(botLoginUrl).searchParams.get("start");

    await web.bot.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: `/start ${payload}` }));

    const markup = web.bot.sent.filter((call) => call.method === "sendMessage").at(-1)?.payload.reply_markup;
    expect(markup).toMatchObject({ inline_keyboard: [[{ login_url: { url: "https://learn.test/login/" } }]] });
    // The site then lands on the account the bot just resolved, not on a second one.
    const { body } = await web.login(telegramId);
    const owner = await web.bot.services.identityRepository.resolveUserId("telegram", String(telegramId));
    expect(body).toMatchObject({ id: owner, onboarded });
  });

  it("brings the learner back to the page the login interrupted", async () => {
    const web = await createWebHarness({ webAppOrigin: "https://learn.test" });
    const telegramId = uniqueTelegramId();
    const start = loginStartPayload("/learn/talk/?session=7d3b9fa0-2483-49f1-a2fc-007b2c95d201");

    await web.bot.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: `/start ${start}` }));

    const markup = web.bot.sent.filter((call) => call.method === "sendMessage").at(-1)?.payload.reply_markup;
    const url = "https://learn.test/login/?next=%2Flearn%2Ftalk%2F%3Fsession%3D7d3b9fa0-2483-49f1-a2fc-007b2c95d201";
    expect(markup).toMatchObject({ inline_keyboard: [[{ login_url: { url } }]] });
  });

  it("rejects a forged login and requests without a session", async () => {
    const web = await createWebHarness();
    const forged = await web.app.inject({
      method: "POST",
      url: "/api/auth/telegram",
      headers: { origin: WEB_ORIGIN },
      payload: { id: 1, auth_date: 1_800_000_000, hash: "0".repeat(64) },
    });
    expect(forged.statusCode).toBe(401);
    expect((await web.call("", "GET", "/api/me")).status).toBe(401);
  });

  it("drops the session of a deactivated user on the next request", async () => {
    const web = await createWebHarness();
    const telegramId = uniqueTelegramId();
    const userId = await arrangeOnboardedTranslator(telegramId);
    const { cookie } = await web.login(telegramId);
    await getDb().$client`update users set is_active = false where id = ${userId}`;

    expect((await web.call(cookie, "GET", "/api/me")).status).toBe(401);
  });
});
