import {
  type LimitKind,
  type LimitOffer,
  limitCopyKeys,
  limitResetAt,
  loadLimitOffer,
  type SupportedLang,
  t,
} from "@polyglot/core";
import { InlineKeyboard } from "grammy";
import { buildUpgradeKeyboard } from "../scenes/helpers/subscription.helper.js";
import type { BotContext } from "../types.js";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** The glyph that carries the tone, so it never rests on wording alone. */
const OFFER_GLYPH: Record<LimitOffer, string> = { upgrade: "⏳", gentle: "💛", rest: "✨" };

/**
 * "in 3 hours", "in 23 days" — relative, like the web notice, because a clock time
 * would need the learner's time zone spelled out.
 */
export function formatResetIn(at: Date, lang: SupportedLang, now: Date = new Date()): string {
  const diff = at.getTime() - now.getTime();
  const formatter = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  if (diff <= MINUTE_MS) return formatter.format(1, "minute");
  if (diff < HOUR_MS) return formatter.format(Math.ceil(diff / MINUTE_MS), "minute");
  if (diff <= DAY_MS) return formatter.format(Math.ceil(diff / HOUR_MS), "hour");
  return formatter.format(Math.ceil(diff / DAY_MS), "day");
}

/** The refusal text for a reached allowance, in the tone the shared rule picked. */
export function limitNoticeText(
  kind: LimitKind,
  offer: LimitOffer,
  lang: SupportedLang,
  resetAt: Date | null,
  now: Date = new Date(),
): string {
  const keys = limitCopyKeys(kind, offer);
  const fact = t(keys.fact, lang, { time: resetAt ? formatResetIn(resetAt, lang, now) : "" });
  return `${OFFER_GLYPH[offer]} ${fact} ${t(keys.tail, lang)}`;
}

/**
 * Replies to a reached allowance (Task 91 §3.3): a learner who has not paid gets the
 * upgrade button; a paying one is thanked and offered only a quiet comparison; on the
 * top plan nothing is sold.
 */
export async function replyLimitReached(
  ctx: BotContext,
  kind: LimitKind,
  lang: SupportedLang,
  options: { reached?: number; resetAt?: Date } = {},
): Promise<void> {
  const offer = await loadLimitOffer(
    {
      settings: ctx.services.settings,
      ...(ctx.services.subscriptionRepository ? { subscriptions: ctx.services.subscriptionRepository } : {}),
    },
    { id: ctx.user.id, subscriptionPlan: ctx.user.subscriptionPlan },
    kind,
    options.reached,
  );
  const text = limitNoticeText(kind, offer, lang, options.resetAt ?? limitResetAt(kind));
  if (offer === "upgrade") {
    await ctx.reply(text, { reply_markup: buildUpgradeKeyboard(lang) });
  } else if (offer === "gentle") {
    await ctx.reply(text, { reply_markup: new InlineKeyboard().text(t("web.limit.compare", lang), "plan:upgrade") });
  } else {
    await ctx.reply(text);
  }
}
