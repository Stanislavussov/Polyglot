/**
 * Learning hub — `/learn` and the 🎓 category button.
 *
 * The practice modes used to be spread across the reply keyboard and the command list;
 * the hub gathers them behind one button. (`/mentor` also has a hot button of its own.)
 *
 * Each entry delegates to the command handler that already owned the mode; this file
 * is navigation and nothing else.
 */

import {
  defaultFeatureAccess,
  FEATURE_KEYS,
  type FeatureKey,
  type I18nKey,
  isSupported,
  logEvent,
  type SupportedLang,
  t,
} from "@polyglot/core";
import { InlineKeyboard } from "grammy";
import type { BotContext } from "../types.js";
import { handleFlashcardCommand } from "./flashcard.scene.js";
import { dismissMenuMessage } from "./helpers/edit-message.helper.js";
import { handleExpressionsCommand } from "./helpers/expressions.helper.js";
import { handleVideosCommand } from "./helpers/video-vocabulary.helper.js";
import { handlePickWordsCommand } from "./helpers/word-picker.helper.js";
import { handleMentorCommand } from "./mentor.scene.js";
import { handleMistakesStart } from "./mistakes.scene.js";

interface LearnMode {
  readonly callback: string;
  readonly icon: string;
  readonly labelKey: I18nKey;
  readonly run: (ctx: BotContext) => Promise<void>;
  /** Shown and run only for a learner with this feature. */
  readonly feature?: FeatureKey;
}

/**
 * Modes in render order: what to do with words you do not have yet, then the drill
 * over words you do, then the open-ended sources.
 */
const LEARN_MODES: readonly LearnMode[] = [
  { callback: "lrn:pick", icon: "✨", labelKey: "menuBtnPickWords", run: handlePickWordsCommand },
  { callback: "lrn:cards", icon: "🎴", labelKey: "menuBtnFlashcards", run: handleFlashcardCommand },
  { callback: "lrn:videos", icon: "🎬", labelKey: "menuBtnVideos", run: handleVideosCommand },
  { callback: "lrn:mentor", icon: "🧑‍🏫", labelKey: "menuBtnMentor", run: handleMentorCommand },
  { callback: "lrn:expr", icon: "💬", labelKey: "menuBtnExpressions", run: handleExpressionsCommand },
  {
    callback: "lrn:mistakes",
    icon: "🩹",
    labelKey: "learnBtnMistakes",
    run: handleMistakesStart,
    feature: FEATURE_KEYS.liveConversation,
  },
];

/** The hub's 🔁 Review entry was merged into Cards (Task 85); its buttons still sit in chat history. */
const LEGACY_MODE_CALLBACKS: Readonly<Record<string, string>> = { "lrn:review": "lrn:cards" };

/**
 * Where the hub's ⬅️ button goes. A literal rather than an import from `menu.scene.ts`,
 * which imports this file to render the hub — importing back would close a cycle.
 */
export const LEARN_BACK_CALLBACK = "menu:root";

/**
 * Every hub callback — the match list for the router.
 *
 * `lrn:` and not `learn:`: `LEGACY_ONBOARDING_CALLBACK_PATTERN` is `/^(?:lang|learn|level):/`,
 * the prefixes the pre-Task-72 onboarding conversation emitted. It is registered ahead of
 * this one, so a `learn:` hub button would be swallowed by the legacy onboarding handler
 * and answer nothing at all.
 */
export const LEARN_CALLBACK_PATTERN = /^lrn:/;

/** What the hub shows beyond the modes every learner has. */
export interface LearnHubAccess {
  readonly features: ReadonlySet<FeatureKey>;
  /** The web call screen; null when the learner lacks the feature or the bot knows no web origin. */
  readonly talkUrl: string | null;
}

const BASIC_HUB: LearnHubAccess = { features: new Set(), talkUrl: null };

export function buildLearnKeyboard(lang: SupportedLang, access: LearnHubAccess = BASIC_HUB): InlineKeyboard {
  const kb = new InlineKeyboard();
  // A voice call needs a microphone stream the Bot API does not have, so it opens on the web.
  if (access.talkUrl) kb.url(`🎙 ${t("learnBtnTalk", lang)}`, access.talkUrl).row();
  for (const mode of LEARN_MODES) {
    if (mode.feature && !access.features.has(mode.feature)) continue;
    kb.text(`${mode.icon} ${t(mode.labelKey, lang)}`, mode.callback).row();
  }
  kb.text(`⬅️ ${t("back", lang)}`, LEARN_BACK_CALLBACK).row();
  return kb;
}

async function hasFeature(ctx: BotContext, feature: FeatureKey): Promise<boolean> {
  const access = ctx.services.featureAccess ?? defaultFeatureAccess;
  return (await access.checkFeatureAccess(ctx.user, feature)).hasAccess;
}

export async function resolveLearnHubAccess(ctx: BotContext): Promise<LearnHubAccess> {
  if (!(await hasFeature(ctx, FEATURE_KEYS.liveConversation))) return BASIC_HUB;
  return {
    features: new Set([FEATURE_KEYS.liveConversation]),
    talkUrl:
      ctx.webAppOrigin && (await hasFeature(ctx, FEATURE_KEYS.liveTalk)) ? `${ctx.webAppOrigin}/learn/talk/` : null,
  };
}

async function resolveLang(ctx: BotContext): Promise<SupportedLang> {
  const settings = await ctx.services.userRepository.getSettings(ctx.user.id);
  const iLang = settings?.interfaceLang ?? "en";
  return isSupported(iLang) ? iLang : "en";
}

/** `/learn` — opens the hub as its own message, with nothing to edit in place. */
export async function handleLearnCommand(ctx: BotContext): Promise<void> {
  const lang = await resolveLang(ctx);
  logEvent("menu.hub_opened", { hub: "learn" });
  await ctx.reply(t("learnHubTitle", lang), {
    reply_markup: buildLearnKeyboard(lang, await resolveLearnHubAccess(ctx)),
  });
}

/**
 * Runs the mode a hub button names.
 *
 * The hub message is removed first: every mode answers with a screen of its own, and
 * a stale menu left above it invites a second tap into a mode the user already left.
 * Deletion is best-effort — Telegram refuses it on a message older than 48 hours, and
 * a lingering menu is not worth failing the tap over.
 */
export async function handleLearnModeCallback(ctx: BotContext): Promise<void> {
  const data = ctx.callbackQuery?.data ?? "";
  const callback = LEGACY_MODE_CALLBACKS[data] ?? data;
  const mode = LEARN_MODES.find((candidate) => candidate.callback === callback);
  if (!mode) {
    await ctx.answerCallbackQuery();
    return;
  }

  // The keyboard is not the gate: a hub rendered before access changed still carries the button.
  if (mode.feature && !(await hasFeature(ctx, mode.feature))) {
    await ctx.answerCallbackQuery();
    return;
  }

  await ctx.answerCallbackQuery();
  await dismissMenuMessage(ctx);
  logEvent("menu.hub_mode_selected", { hub: "learn", mode: mode.callback });
  await mode.run(ctx);
}
