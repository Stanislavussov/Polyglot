/**
 * The level test in the bot (Task 100): the same questions, rules and stored result as on the site.
 *
 * A button carries every answer given so far, so nothing is kept in the session: the test survives a restart, and a
 * button pressed twice only draws the same question again.
 */
import {
  defaultFeatureAccess,
  FEATURE_KEYS,
  formatLongDate,
  getLangDisplay,
  hasPlacementTest,
  isSupported,
  logEvent,
  PLACEMENT_BEGINNER,
  PLACEMENT_SKIP,
  placementLean,
  placementOf,
  placementOpensAt,
  placementOptions,
  placementSummary,
  type SupportedLang,
  t,
  takePlacement,
} from "@polyglot/core";
import { InlineKeyboard } from "grammy";
import { getRequestSettings } from "../middlewares/request-settings.js";
import { trackFeature } from "../observability/product-events.js";
import { esc } from "../renderers/card-sections.js";
import type { BotContext } from "../types.js";
import { editMessageTextOrReply } from "./helpers/edit-message.helper.js";
import { ensurePaidFeatureForMessage } from "./helpers/paid-feature.helper.js";

export const LEVEL_TEST_CALLBACK_PATTERN = /^lvt:/;

/** `lvt:en` opens a language; `lvt:en:` begins its test, and what follows are the answers. */
const TAP_PATTERN = /^lvt:([a-z]{2,8})(?::([012x]{0,24}|new))?$/;

interface Screen {
  text: string;
  keyboard: InlineKeyboard;
}

async function learner(ctx: BotContext): Promise<{ lang: SupportedLang; tested: string[] }> {
  const settings = await getRequestSettings(ctx, ctx.user.id);
  const lang = settings?.interfaceLang ?? "en";
  return {
    lang: isSupported(lang) ? lang : "en",
    tested: (settings?.learningLangs ?? []).filter(hasPlacementTest),
  };
}

const summaryText = (summary: { title: string; text: string }): string =>
  `<b>${esc(summary.title)}</b>\n\n${esc(summary.text)}`;

const waitText = (until: Date, lang: SupportedLang): string =>
  t("web.path.level.wait", lang, { date: formatLongDate(until, lang) });

function chooseLanguage(languages: readonly string[], lang: SupportedLang): Screen {
  const keyboard = new InlineKeyboard();
  for (const code of languages) keyboard.text(getLangDisplay(code), `lvt:${code}`).row();
  return { text: `<b>${esc(t("web.path.level.title", lang))}</b>`, keyboard };
}

/** The plan lives on the site: a result with nothing after it left people asking what to do next. */
function addPlanButton(ctx: BotContext, keyboard: InlineKeyboard, lang: SupportedLang): void {
  if (ctx.webAppOrigin) keyboard.url(t("web.path.open", lang), `${ctx.webAppOrigin}/path/`).row();
}

/** What is known of one language: its result, or what the test is, and the way in. */
async function languageScreen(ctx: BotContext, code: string, lang: SupportedLang): Promise<Screen> {
  const { last, test } = placementOf(await ctx.services.placementRepository.all(ctx.user.id), code);
  const head = esc(getLangDisplay(code));
  const keyboard = new InlineKeyboard();
  if (!last) {
    keyboard
      .text(t("web.path.level.start", lang), `lvt:${code}:`)
      .row()
      .text(t("web.path.level.beginner", lang), `lvt:${code}:${PLACEMENT_BEGINNER}`);
    return { text: `${head}\n\n${esc(t("web.path.level.intro", lang))}`, keyboard };
  }
  const until = placementOpensAt(test, ctx.user, new Date());
  addPlanButton(ctx, keyboard, lang);
  if (!until) keyboard.text(t("web.path.level.again", lang), `lvt:${code}:`);
  const lines = [
    head,
    summaryText(placementSummary(last, lang, placementLean(last))),
    ...(until ? [esc(waitText(until, lang))] : []),
  ];
  return { text: lines.join("\n\n"), keyboard };
}

/** Null: the button belongs to no test we have. */
async function stepScreen(ctx: BotContext, code: string, answers: string, lang: SupportedLang): Promise<Screen | null> {
  const step = await takePlacement(ctx.services.placementRepository, {
    learner: ctx.user,
    lang: code,
    answers,
    now: new Date(),
  });
  if (!step) return null;
  const keyboard = new InlineKeyboard();
  if (step.status === "wait") return { text: esc(waitText(step.until, lang)), keyboard };
  if (step.status === "done") {
    logEvent("placement.finished", { channel: "bot", lang: code, from: step.range.from, to: step.range.to });
    addPlanButton(ctx, keyboard, lang);
    const scope = answers === PLACEMENT_BEGINNER ? "" : `\n\n<i>${esc(t("web.path.level.scope", lang))}</i>`;
    return { text: summaryText(placementSummary(step.range, lang, step.lean)) + scope, keyboard };
  }
  const [question] = step.questions;
  if (!question) return null;
  placementOptions(question).forEach((option, index) => {
    keyboard.text(option, `lvt:${code}:${answers}${index}`).row();
  });
  keyboard.text(t("web.path.level.dontKnow", lang), `lvt:${code}:${answers}${PLACEMENT_SKIP}`);
  return { text: `${esc(t("web.path.level.question", lang))}\n\n<b>${esc(question.sentence)}</b>`, keyboard };
}

/** From the learning hub: straight to the only language, or a choice of several. */
export async function handleLevelTestStart(ctx: BotContext): Promise<void> {
  const { lang, tested } = await learner(ctx);
  if (!(await ensurePaidFeatureForMessage(ctx, FEATURE_KEYS.path, lang))) return;
  trackFeature(ctx, "path");
  const [first] = tested;
  if (!first) {
    await ctx.reply(t("web.path.level.none", lang));
    return;
  }
  const { text, keyboard } =
    tested.length === 1 ? await languageScreen(ctx, first, lang) : chooseLanguage(tested, lang);
  await ctx.reply(text, { parse_mode: "HTML", reply_markup: keyboard });
}

export async function handleLevelTestCallback(ctx: BotContext): Promise<void> {
  const [, code, answers] = TAP_PATTERN.exec(ctx.callbackQuery?.data ?? "") ?? [];
  const access = ctx.services.featureAccess ?? defaultFeatureAccess;
  const open = (await access.checkFeatureAccess(ctx.user, FEATURE_KEYS.path)).hasAccess;
  const { lang, tested } = await learner(ctx);
  // A language dropped since the button was drawn has no Path to put a level on.
  const screen =
    !open || !code || !tested.includes(code)
      ? null
      : answers === undefined
        ? await languageScreen(ctx, code, lang)
        : await stepScreen(ctx, code, answers, lang);
  await ctx.answerCallbackQuery();
  if (screen) await editMessageTextOrReply(ctx, screen.text, { parse_mode: "HTML", reply_markup: screen.keyboard });
}
