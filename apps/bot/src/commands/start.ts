import { isSupported, logger, type SupportedLang, t } from "@polyglot/core";
import { readSignInStartPayload } from "@polyglot/core/login-link";
import { InlineKeyboard } from "grammy";
import { installMainKeyboard } from "../middlewares/main-keyboard.js";
import { getRequestSettings } from "../middlewares/request-settings.js";
import { startOnboarding } from "../onboarding/onboarding-handlers.js";
import { sendUpgradeScreen } from "../scenes/helpers/subscription.helper.js";
import type { BotContext } from "../types.js";
import { resolveChatLang } from "../utils/chat-lang.js";
import { setUserCommands } from "./commands.js";
import { activatePromoInChat } from "./promo.js";
import { askWebLogin } from "./web-login.js";

/** `login` or `login_<page>`: the link of login pages opened before sign-ins were confirmed in the bot. */
const START_PAYLOAD_OLD_LOGIN = /^login(?:_|$)/;
/** `t.me/<bot>?start=plan` — the deep link the web plan page opens. */
const START_PAYLOAD_PLAN = "plan";
/** `t.me/<bot>?start=promo_<CODE>` — a promo code as a link. */
const START_PAYLOAD_PROMO = "promo_";

/**
 * Telegram signs the person's id into the button's address, so whoever taps it signs in as
 * themselves; nothing secret travels in the deep link that brought them here.
 */
async function sendWebLogin(ctx: BotContext, userId: number, loginUrl: string): Promise<void> {
  const lang = resolveChatLang(ctx, await getRequestSettings(ctx, userId));
  await ctx.reply(t("webLoginPrompt", lang), {
    reply_markup: new InlineKeyboard().login(t("webLoginButton", lang), loginUrl),
  });
}

/**
 * /start command handler.
 *
 * - If user is not onboarded → render the onboarding screen they are up to
 * - If user is already onboarded → show the main menu
 */
export async function startCommand(ctx: BotContext): Promise<void> {
  const user = ctx.user;

  if (!user) {
    logger.error("startCommand called without user in context");
    return;
  }

  // Ahead of onboarding: a new learner who chose the website finishes it there.
  const payload = typeof ctx.match === "string" ? ctx.match : "";
  const challenge = readSignInStartPayload(payload);
  if (challenge) {
    await askWebLogin(ctx, challenge);
    return;
  }
  if (ctx.webAppOrigin && START_PAYLOAD_OLD_LOGIN.test(payload)) {
    await sendWebLogin(ctx, user.id, `${ctx.webAppOrigin}/login/`);
    return;
  }

  // Also ahead of onboarding, which keeps no memory of the link that started it.
  if (payload.startsWith(START_PAYLOAD_PROMO)) {
    await activatePromoInChat(ctx, payload.slice(START_PAYLOAD_PROMO.length));
  }

  if (user.onboarded) {
    // User already onboarded — restore translate mode and persist to DB
    ctx.session.activeMode = "translate";
    ctx.session.needsTranslateReminder = true;
    await ctx.services.userRepository.updateActiveMode(user.id, "translate");
    const settings = await ctx.services.userRepository.getSettings(user.id);
    const rawLang = settings?.interfaceLang ?? "en";
    const lang: SupportedLang = isSupported(rawLang) ? rawLang : "en";
    const chatId = ctx.from?.id;
    if (chatId) {
      await setUserCommands(ctx.api, chatId, lang);
    }
    // /start re-installs the main-menu keyboard, so the one-time hint from
    // mainKeyboardMiddleware would be redundant for this chat. The greeting is the
    // keyboard's carrier message and therefore stays in the chat — see
    // `installMainKeyboard` for why deleting it would take the menu with it.
    await installMainKeyboard(ctx, t("welcomeBack", lang), lang);
    // The web app's "upgrade" link lands here: buying is Telegram-bound, so the web sends people to this screen.
    if (ctx.match === START_PAYLOAD_PLAN) await sendUpgradeScreen(ctx, lang);
  } else {
    // Onboarding is stateless (Task 72): resume on the furthest screen reached,
    // never restart from screen 0.
    await startOnboarding(ctx);
  }
}
