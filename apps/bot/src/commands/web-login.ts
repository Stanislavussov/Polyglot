import { createWebLogin, logEvent, t } from "@polyglot/core";
import { loginCode, type SignInFrom } from "@polyglot/core/login-link";
import { InlineKeyboard } from "grammy";
import { getRequestSettings } from "../middlewares/request-settings.js";
import type { BotContext } from "../types.js";
import { resolveChatLang } from "../utils/chat-lang.js";

export const WEB_LOGIN_PATTERN = /^weblogin:(?:(ok|app):([A-Za-z0-9_-]{43})|no)$/;

/**
 * Asks before signing the page in: anyone can send a sign-in link of their own, and confirming it
 * would open this person's account on the sender's screen. The code is on the page they opened themselves.
 */
export async function askWebLogin(ctx: BotContext, challenge: string, from: SignInFrom): Promise<void> {
  const user = ctx.user;
  if (!user || !ctx.from) return;
  const lang = resolveChatLang(ctx, await getRequestSettings(ctx, user.id));
  const account = ctx.from.username ? `@${ctx.from.username}` : ctx.from.first_name;
  const text = [t("webLoginConfirm", lang, { account, code: loginCode(challenge) })];
  // Telegram and Google open separate accounts that are never merged, so say it before a second one is made.
  if (!user.onboarded) text.push(t("webLoginNewAccount", lang));
  await ctx.reply(text.join("\n\n"), {
    reply_markup: new InlineKeyboard()
      .text(t("webLoginYes", lang), `weblogin:${from === "app" ? "app" : "ok"}:${challenge}`)
      .row()
      .text(t("webLoginNo", lang), "weblogin:no"),
  });
}

export async function handleWebLoginCallback(ctx: BotContext): Promise<void> {
  const user = ctx.user;
  if (!user) return;
  const challenge = ctx.match?.[2];
  const fromApp = ctx.match?.[1] === "app";
  if (challenge) await createWebLogin(ctx.services.webLoginRepository).approve(challenge, user.id);
  logEvent("web.login_answered", { userId: user.id, approved: Boolean(challenge) });
  await ctx.answerCallbackQuery();
  const lang = resolveChatLang(ctx, await getRequestSettings(ctx, user.id));
  // No link to the site here: it would open another browser, signed in to who knows which account. Nor can one
  // open the installed app, as iOS sends every link to the browser; so the text says where to go.
  const answer = fromApp ? "webLoginDoneApp" : challenge ? "webLoginDone" : "webLoginDenied";
  await ctx.editMessageText(t(answer, lang));
}
