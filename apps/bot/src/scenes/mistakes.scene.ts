/**
 * "Fix my mistakes" in the bot (Task 90): the same review queue as the web's "My mistakes" —
 * spoken mistakes from calls and written ones from grammar checks — one card at a time.
 * The learner reads their own sentence, answers in their head, opens the fix and says
 * whether they knew it.
 */

import {
  defaultFeatureAccess,
  FEATURE_KEYS,
  isSupported,
  type LearningMistake,
  logEvent,
  recordMistakeAnswer,
  type SupportedLang,
  t,
} from "@polyglot/core";
import { InlineKeyboard } from "grammy";
import { getRequestSettings } from "../middlewares/request-settings.js";
import { trackPractice } from "../observability/product-events.js";
import {
  MISTAKES_PRACTICE_CALLBACK,
  renderMistakeAnswer,
  renderMistakeQuestion,
  renderMistakeVerdict,
} from "../renderers/mistake.renderer.js";
import type { BotContext } from "../types.js";
import { editMessageTextOrReply } from "./helpers/edit-message.helper.js";
import { ensurePaidFeatureForMessage } from "./helpers/paid-feature.helper.js";

export const MISTAKES_CALLBACK_PATTERN = /^mst:/;

const SHOW_PATTERN = /^mst:show:(\d+)$/;
const ANSWER_PATTERN = /^mst:ans:(\d+):([01])$/;

async function resolveLang(ctx: BotContext): Promise<SupportedLang> {
  const lang = (await getRequestSettings(ctx, ctx.user.id))?.interfaceLang ?? "en";
  return isSupported(lang) ? lang : "en";
}

async function hasAccess(ctx: BotContext): Promise<boolean> {
  const access = ctx.services.featureAccess ?? defaultFeatureAccess;
  return (await access.checkFeatureAccess(ctx.user, FEATURE_KEYS.mistakes)).hasAccess;
}

/**
 * The mistake behind a card, if the card still asks a live question. A card answered once is
 * rescheduled into the future, so a second tap on it (or on a copy scrolled up in the chat)
 * must not count as another right answer.
 */
async function dueMistake(ctx: BotContext, id: number, now: Date): Promise<LearningMistake | null> {
  const mistake = await ctx.services.learningMistakeRepository.get(id, ctx.user.id);
  if (!mistake || mistake.resolvedAt || mistake.dueDate > now) return null;
  return mistake;
}

async function sendNextCard(ctx: BotContext, lang: SupportedLang, afterAnswer: boolean): Promise<void> {
  const [next] = await ctx.services.learningMistakeRepository.listDue(ctx.user.id, new Date(), 1);
  if (next && !afterAnswer) trackPractice(ctx, "mistakes", "started");
  if (!next) {
    if (afterAnswer) trackPractice(ctx, "mistakes", "finished");
    await ctx.reply(t(afterAnswer ? "mistakesDone" : "mistakesNoneDue", lang));
    return;
  }
  await ctx.reply(renderMistakeQuestion(next, lang), {
    parse_mode: "HTML",
    reply_markup: new InlineKeyboard().text(t("mistakeShowAnswer", lang), `mst:show:${next.id}`),
  });
}

/** Mistakes waiting for review, for a learner who has the feature; 0 for everyone else. */
export async function dueMistakeCount(ctx: BotContext): Promise<number> {
  if (!(await hasAccess(ctx))) return 0;
  return ctx.services.learningMistakeRepository.countDue(ctx.user.id, new Date());
}

/** Hub entry: the first due card, or a word that there is nothing to practise. */
export async function handleMistakesStart(ctx: BotContext): Promise<void> {
  const lang = await resolveLang(ctx);
  if (!(await ensurePaidFeatureForMessage(ctx, FEATURE_KEYS.mistakes, lang))) return;
  logEvent("mistakes.practice_started", { channel: "bot" });
  await sendNextCard(ctx, lang, false);
}

async function showAnswer(ctx: BotContext, id: number, lang: SupportedLang): Promise<void> {
  const mistake = await dueMistake(ctx, id, new Date());
  if (!mistake) {
    await ctx.answerCallbackQuery({ text: t("mistakeGone", lang) });
    return;
  }
  await ctx.answerCallbackQuery();
  await editMessageTextOrReply(ctx, renderMistakeAnswer(mistake, lang), {
    parse_mode: "HTML",
    reply_markup: new InlineKeyboard()
      .text(`✅ ${t("mistakeKnew", lang)}`, `mst:ans:${id}:1`)
      .text(`❌ ${t("mistakeForgot", lang)}`, `mst:ans:${id}:0`),
  });
}

async function answer(ctx: BotContext, id: number, knew: boolean, lang: SupportedLang): Promise<void> {
  const now = new Date();
  const mistake = await dueMistake(ctx, id, now);
  const result = mistake
    ? await recordMistakeAnswer(ctx.services.learningMistakeRepository, {
        userId: ctx.user.id,
        mistakeId: id,
        knew,
        now,
      })
    : null;
  if (!mistake || !result) {
    await ctx.answerCallbackQuery({ text: t("mistakeGone", lang) });
    return;
  }
  await ctx.answerCallbackQuery();
  logEvent("mistakes.answered", { channel: "bot", knew, resolved: result.resolved });
  await editMessageTextOrReply(ctx, `${renderMistakeAnswer(mistake, lang)}\n\n${renderMistakeVerdict(result, lang)}`, {
    parse_mode: "HTML",
  });
  await sendNextCard(ctx, lang, true);
}

export async function handleMistakesCallback(ctx: BotContext): Promise<void> {
  const data = ctx.callbackQuery?.data ?? "";
  if (!(await hasAccess(ctx))) {
    await ctx.answerCallbackQuery();
    return;
  }
  const lang = await resolveLang(ctx);

  if (data === MISTAKES_PRACTICE_CALLBACK) {
    await ctx.answerCallbackQuery();
    logEvent("mistakes.practice_started", { channel: "bot" });
    await sendNextCard(ctx, lang, false);
    return;
  }
  const show = SHOW_PATTERN.exec(data);
  if (show) {
    await showAnswer(ctx, Number(show[1]), lang);
    return;
  }
  const answered = ANSWER_PATTERN.exec(data);
  if (answered) {
    await answer(ctx, Number(answered[1]), answered[2] === "1", lang);
    return;
  }
  await ctx.answerCallbackQuery();
}
