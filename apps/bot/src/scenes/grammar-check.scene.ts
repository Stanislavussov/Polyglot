/**
 * Grammar check scene — `/check` and the ✍️ hot button enter the mode.
 *
 * Whoever the admin panel gives the check to has a daily limit of their plan on top;
 * a spent day refuses the entry with the same limit notice a spent turn would get.
 */
import { FEATURE_KEYS, isSupported, type SupportedLang, t } from "@polyglot/core";
import { getRequestSettings } from "../middlewares/request-settings.js";
import { trackProductEvent } from "../observability/product-events.js";
import type { BotContext } from "../types.js";
import { ensureGrammarCheckDailyQuota } from "../utils/ai-quota.js";
import { disarmPendingPrompts } from "../utils/disarm-prompts.js";
import { grammarExitKeyboard } from "./helpers/grammar-check.helper.js";
import { ensurePaidFeatureForMessage } from "./helpers/paid-feature.helper.js";

export async function handleGrammarCheckCommand(ctx: BotContext): Promise<void> {
  const settings = await getRequestSettings(ctx, ctx.user.id);
  const iLang = settings?.interfaceLang ?? "en";
  const lang: SupportedLang = isSupported(iLang) ? iLang : "en";

  if (!(await ensurePaidFeatureForMessage(ctx, FEATURE_KEYS.grammar, lang))) return;

  // Gate BEFORE touching the mode: a plan without checks, or a spent day, must
  // not leave the user in a mode where every message answers with a refusal.
  if (!(await ensureGrammarCheckDailyQuota(ctx, ctx.user.subscriptionPlan, lang))) {
    return;
  }

  disarmPendingPrompts(ctx.session);
  ctx.session.activeMode = "grammar";
  await ctx.services.userRepository.updateActiveMode(ctx.user.id, "grammar");
  trackProductEvent(ctx, "mode.switched", "grammar");
  // A message held by the mentor's idle prompt belongs to a mode the user just left.
  ctx.session.mentorIdlePrompt = undefined;

  await ctx.reply(t("grammarCheckModeOn", lang), { reply_markup: grammarExitKeyboard(lang) });
}
