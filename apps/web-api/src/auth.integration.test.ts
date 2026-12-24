/**
 * AC 1 — Telegram Login on the web opens a session on the bot user's row, and
 * creates (not onboarded) a user the bot has never seen.
 */

import { getDb, userRepository, webLoginRepository } from "@polyglot/adapter-db";
import { loginChallenge, loginCode, newLoginSecret, signInStartPayload } from "@polyglot/core/login-link";
import { WEB_RELEASE, WEB_RELEASE_HEADER } from "@polyglot/core/web-release";
import { describe, expect, it } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { callbackQueryUpdate, messageUpdate } from "../../bot/src/test-helpers/integration/bot-harness.js";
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
    { who: "a brand-new person", from: "page", onboarded: false },
    { who: "a bot user", from: "page", onboarded: true },
    { who: "a bot user", from: "app", onboarded: true },
  ] as const)("signs in the waiting $from after $who confirms in the bot, once", async ({ from, onboarded }) => {
    const web = await createWebHarness();
    const telegramId = uniqueTelegramId();
    if (onboarded) await arrangeOnboardedTranslator(telegramId);
    const secret = newLoginSecret();
    const challenge = await loginChallenge(secret);
    const claim = () => web.call("", "POST", "/api/auth/telegram/claim", { secret });

    await web.bot.dispatch(
      messageUpdate({ chatId: telegramId, fromId: telegramId, text: `/start ${signInStartPayload(challenge, from)}` }),
    );

    // The question names the code on the page; asking alone opens nothing.
    const question = web.bot.sent.filter((call) => call.method === "sendMessage").at(-1)?.payload;
    expect(question?.text).toContain(loginCode(challenge));
    const yes = `weblogin:${from === "app" ? "app" : "ok"}:${challenge}`;
    expect(question?.reply_markup).toMatchObject({
      inline_keyboard: [[{ callback_data: yes }], [{ callback_data: "weblogin:no" }]],
    });
    expect((await claim()).body).toEqual({ me: null });

    web.bot.reset();
    await web.bot.dispatch(callbackQueryUpdate({ chatId: telegramId, fromId: telegramId, messageId: 1, data: yes }));

    // Where to go back to, in words only: a link would open the browser, whichever window the sign-in began in.
    const done = web.bot.sent.find((call) => call.method === "editMessageText")?.payload;
    expect(String(done?.text).includes("home screen")).toBe(from === "app");
    expect(done?.reply_markup).toBeUndefined();
    const claimed = await web.app.inject({
      method: "POST",
      url: "/api/auth/telegram/claim",
      headers: { origin: WEB_ORIGIN },
      payload: { secret },
    });
    const owner = await web.bot.services.identityRepository.resolveUserId("telegram", String(telegramId));
    expect(claimed.json()).toMatchObject({ me: { id: owner, onboarded } });
    const cookie = String(claimed.headers["set-cookie"]).split(";")[0] ?? "";
    expect((await web.call(cookie, "GET", "/api/me")).body).toMatchObject({ id: owner });
    expect((await claim()).body).toEqual({ me: null });
  });

  it("signs nobody in after a no, an expired yes, or for a deactivated account", async () => {
    const web = await createWebHarness();
    const telegramId = uniqueTelegramId();
    const userId = await arrangeOnboardedTranslator(telegramId);
    const secret = newLoginSecret();
    const challenge = await loginChallenge(secret);
    const claim = () => web.call("", "POST", "/api/auth/telegram/claim", { secret });
    const tap = (data: string) =>
      web.bot.dispatch(callbackQueryUpdate({ chatId: telegramId, fromId: telegramId, messageId: 1, data }));

    await tap("weblogin:no");
    expect((await claim()).body).toEqual({ me: null });

    await webLoginRepository.approve(challenge, userId, new Date(Date.now() - 1000));
    expect((await claim()).body).toEqual({ me: null });

    await tap(`weblogin:ok:${challenge}`);
    await getDb().$client`update users set is_active = false where id = ${userId}`;
    expect((await claim()).status).toBe(401);
  });

  it("sends a login page saved before the update to be reopened, not to a browser", async () => {
    const web = await createWebHarness({ webAppOrigin: "https://learn.test" });
    const telegramId = uniqueTelegramId();

    await web.bot.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: "/start login_L2xlYXJuLw" }));

    const answer = web.bot.sent.filter((call) => call.method === "sendMessage").at(-1)?.payload;
    expect(answer?.text).toContain("out of date");
    expect(answer?.reply_markup).toBeUndefined();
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

  it("names the site's release in every API answer, a refusal too, so an old page can tell it is too old", async () => {
    const web = await createWebHarness();
    for (const url of ["/api/auth/config", "/api/me"]) {
      const res = await web.app.inject({ method: "GET", url });
      expect(res.headers[WEB_RELEASE_HEADER]).toBe(String(WEB_RELEASE));
    }
  });
});
