import {
  activatePromo,
  defaultFeatureAccess,
  formatLongDate,
  type I18nKey,
  type PromoOutcome,
  type SupportedLang,
  t,
} from "@polyglot/core";
import { getRequestSettings } from "../middlewares/request-settings.js";
import type { BotContext } from "../types.js";
import { resolveChatLang } from "../utils/chat-lang.js";

/** The feature names the website uses: they carry no emoji, so they fit inside a sentence. */
export function featureNames(features: readonly string[], lang: SupportedLang): string {
  return features.map((feature) => t(`web.plan.feature.${feature}` as I18nKey, lang)).join(", ");
}

function outcomeText(outcome: PromoOutcome, lang: SupportedLang, timeZone: string | undefined): string {
  switch (outcome.status) {
    case "unknown":
      return t("web.promo.unknown", lang);
    case "expired":
      return t("web.promo.expired", lang);
    case "used_up":
      return t("web.promo.usedUp", lang);
    case "included":
      return t("web.promo.included", lang, { features: outcome.plan ?? featureNames(outcome.features, lang) });
    case "has_plan":
      return t("web.promo.hasPlan", lang, { plan: outcome.plan });
  }
  const { status, expiresAt } = outcome;
  const features = outcome.plan ?? featureNames(outcome.features, lang);
  const open = expiresAt
    ? t("web.promo.openUntil", lang, { date: formatLongDate(expiresAt, lang, timeZone), features })
    : t("web.promo.openForever", lang, { features });
  if (status === "granted") return `🎁 ${open}`;
  const used = t("web.promo.alreadyUsed", lang);
  return expiresAt && expiresAt.getTime() <= Date.now() ? used : `${used}\n${open}`;
}

/** Activates the code for whoever is in the chat and says what it opened, or why it did not. */
export async function activatePromoInChat(ctx: BotContext, code: string): Promise<void> {
  const settings = await getRequestSettings(ctx, ctx.user.id);
  const lang = resolveChatLang(ctx, settings);
  const { promoRepository, subscriptionRepository, featureAccess } = ctx.services;
  const outcome = await activatePromo(
    {
      promo: promoRepository,
      featureAccess: featureAccess ?? defaultFeatureAccess,
      settings: ctx.services.settings,
      ...(subscriptionRepository && { subscriptions: subscriptionRepository }),
    },
    ctx.user,
    code,
    "bot",
  );
  await ctx.reply(outcomeText(outcome, lang, settings?.timezone));
}

/** `/promo CODE` — for a code someone was told rather than sent as a link. */
export async function promoCommand(ctx: BotContext): Promise<void> {
  const code = typeof ctx.match === "string" ? ctx.match.trim() : "";
  if (code) return activatePromoInChat(ctx, code);
  await ctx.reply(t("promoUsage", resolveChatLang(ctx, await getRequestSettings(ctx, ctx.user.id))));
}
