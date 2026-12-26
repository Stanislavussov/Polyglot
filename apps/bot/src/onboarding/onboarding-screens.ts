/**
 * The four onboarding screens (Task 72).
 *
 * Screen 0 — hook copy + native language (1 tap, guessed from the Telegram locale)
 * Screen 1 — learning languages with the CEFR level folded in (2 taps per language)
 * Screen 2 — instant wow: a real card from a curated hook word, no typing needed
 * Screen 3 — instruction + tappable entry points into the existing features
 *
 * Screens 0–2 are edited in place whenever the update that triggered them was a
 * button tap, so the whole setup happens in a single message.
 *
 * Every screen records its entry (`users.onboarding_step` + the Prometheus
 * counter) so drop-off is measurable per screen — the old flow only ever recorded
 * steps 1 and 2, which made a CEFR-screen abandon indistinguishable from a demo
 * abandon.
 */
import {
  errorFields,
  grantOnboardingTrial,
  isTrial,
  isUnlimitedRole,
  logEvent,
  type Subscription,
  TRIAL_DAYS,
  TRIAL_EXTENSION_DAYS,
  TRIAL_EXTENSION_WORDS,
  t,
} from "@polyglot/core";
import type { InlineKeyboard } from "grammy";
import { setUserCommands } from "../commands/commands.js";
import { ONBOARDING_SCREENCAST_FILE_ID } from "../constants.js";
import { installMainKeyboard } from "../middlewares/main-keyboard.js";
import { editMessageTextOrReply } from "../scenes/helpers/edit-message.helper.js";
import type { BotContext } from "../types.js";
import { getHookWordsForLangs } from "./hook-cards.js";
import { buildDemoKeyboard, buildLearningKeyboard, buildNativeKeyboard } from "./onboarding-keyboards.js";
import { guessNativeLangFromLocale, type OnboardingState } from "./onboarding-state.js";
import { ONBOARDING_STEPS, type OnboardingStep, recordOnboardingStep } from "./onboarding-steps.js";

/** The terms exist in English and, as Czech law asks of a Czech seller, in Czech. */
const termsUrl = (lang: string): string => `https://polyglot.monster/${lang === "cs" ? "cs/" : ""}terms/`;
const NO_PREVIEW = { is_disabled: true };

/** Send or edit-in-place, depending on whether the current update is a button tap. */
async function present(ctx: BotContext, text: string, keyboard: InlineKeyboard): Promise<void> {
  if (ctx.callbackQuery) {
    // A screen older than Telegram's 48-hour edit window cannot be edited, so the
    // helper sends a fresh message instead. Onboarding is explicitly designed to
    // survive multi-day pauses, so this is a path real users take.
    await editMessageTextOrReply(ctx, text, { reply_markup: keyboard, link_preview_options: NO_PREVIEW });
    return;
  }
  await ctx.reply(text, { reply_markup: keyboard, link_preview_options: NO_PREVIEW });
}

/** Screen 0 — the promise, then the native language in one tap. */
export async function showNativeScreen(ctx: BotContext, state: OnboardingState): Promise<void> {
  const lang = state.interfaceLang;
  const text = [t("onbIntro", lang), t("onbTerms", lang, { url: termsUrl(lang) }), t("onbNativePrompt", lang)].join(
    "\n\n",
  );

  await enterStep(ctx, state, ONBOARDING_STEPS.native);
  await present(ctx, text, buildNativeKeyboard(ctx, lang, guessNativeLangFromLocale(ctx)));
}

/**
 * Screen 1 — learning languages. `expandedLang` replaces the list with that
 * language's compact CEFR row inside the same message; null shows the plain
 * two-column list. The two states ask different questions, so the text switches
 * with the keyboard rather than stacking both prompts.
 */
export async function showLanguagesScreen(
  ctx: BotContext,
  state: OnboardingState,
  expandedLang: string | null,
): Promise<void> {
  const lang = state.interfaceLang;

  if (expandedLang) {
    // The level asked for is the target, not the current one: it drives how hard
    // the cards and examples come out, and a user who names where they already
    // are never gets pushed forward. Hence prompt + hint as one block, legend after.
    const prompt = t("onbLevelPrompt", lang, { lang: ctx.services.languageCache.getLangDisplay(expandedLang) });
    const text = [`${prompt}\n${t("levelTargetHint", lang)}`, t("onbLevelLegend", lang)].join("\n\n");

    await enterStep(ctx, state, ONBOARDING_STEPS.languages);
    await present(ctx, text, buildLearningKeyboard(ctx, state, expandedLang));
    return;
  }

  const parts = [t("chooseLearningLangs", lang)];

  if (state.learningLangs.length > 0) {
    const chips = state.learningLangs
      .map((code) => `✅ ${ctx.services.languageCache.getLangDisplay(code)} → ${state.levels[code]}`)
      .join("\n");
    parts.push(chips);
    // The moment the first language is confirmed, preview the payoff.
    parts.push(t("onbPayoffPreview", lang));
  }

  await enterStep(ctx, state, ONBOARDING_STEPS.languages);
  await present(ctx, parts.join("\n\n"), buildLearningKeyboard(ctx, state, expandedLang));
}

/** Screen 2 — the payoff: tap a curated word, get a real card. Typing is optional. */
export async function showDemoScreen(ctx: BotContext, state: OnboardingState): Promise<void> {
  const lang = state.interfaceLang;
  const hooks = getHookWordsForLangs(state.learningLangs);

  await enterStep(ctx, state, ONBOARDING_STEPS.demo);

  // Granted here, one screen before the first card, and not on the closing screen
  // where it used to sit. The card renderer badges every feature the viewer's plan
  // lacks with the glyph of the tier that sells it (⭐ Plus, 💎 Pro), so a trial
  // handed over after the demo left a newcomer's very first card — the one screen
  // that has to sell the product — covered in locks for features they already
  // held. This screen says nothing about the gift; the closing screen announces it.
  await grantTrialQuietly(ctx, state.userId);

  if (hooks.length === 0) {
    // No curated words for this language set — the typed path is still a full
    // demo, so the screen degrades to a standalone instruction. It cannot reuse
    // `onbDemoOrType`: that line is a continuation of the tap invitation, and on
    // its own above an empty keyboard it reads as an "or" with no first branch.
    await present(ctx, t("onbDemoTypeOnly", lang), buildDemoKeyboard(ctx, state));
    return;
  }

  const text = `${t("onbDemoPrompt", lang)}\n\n${t("onbDemoOrType", lang)}`;
  await present(ctx, text, buildDemoKeyboard(ctx, state));
}

/**
 * Screen 3 — instruction + feature entry points, and the point at which the user
 * is marked onboarded. Called once, immediately after the first card is shown.
 */
export async function showFinalScreen(ctx: BotContext, state: OnboardingState): Promise<void> {
  const lang = state.interfaceLang;

  await sendScreencast(ctx);

  // Read back rather than granted here: the grant happened on the demo screen, an
  // update earlier, so the only honest source is the ledger. A user who arrives
  // with no live trial (theirs was spent, or an internal role never got one) sees
  // no line at all.
  const trial = await activeTrial(ctx, state.userId);

  // One closing message carrying one menu. The mode keyboard rides on this screen
  // rather than a second message after it: the inline feature buttons that used to
  // sit here (dictionary, training, video) were the same modes a second time, and
  // the message that delivered the keyboard then explained them a third. The ⌨️
  // icon is still named inside the copy: the keyboard arrives open and the user
  // collapses it, so an unnamed icon is a menu the user has to rediscover by
  // accident.
  //
  // One key, not three glued together. The screen used to concatenate a "want
  // another?" nudge, the instructions, and `mainMenuHint` — three voices that
  // opened with a question, answered it with "Готово", invited a word twice, and
  // ended on a hint written for users who onboarded before the menu existed. The
  // nudge also fired on the path where the demo produced no card at all.
  //
  // The trial line is the one thing appended to it, and only when a trial was
  // actually granted — this screen is the single place the gift is announced.
  const complete = t("onboardingComplete", lang);
  const closing = trial
    ? `${complete}\n\n${t("onbTrialGranted", lang, {
        days: String(TRIAL_DAYS),
        words: String(TRIAL_EXTENSION_WORDS),
        extraDays: String(TRIAL_EXTENSION_DAYS),
      })}`
    : complete;
  await installMainKeyboard(ctx, closing, lang);

  await ctx.services.userRepository.markOnboarded(state.userId);
  recordOnboardingStep(ONBOARDING_STEPS.complete, "completed");

  // Translate mode is the resting state. The DB is the source of truth — the
  // session write is a best-effort fast path and is guarded because a context
  // rebuilt outside the session middleware can carry no session at all.
  if (ctx.session) {
    ctx.session.activeMode = "translate";
    ctx.session.nextSourceLang = null;
  }
  await ctx.services.userRepository.updateActiveMode(state.userId, "translate");

  const chatId = ctx.from?.id;
  if (chatId && ctx.user) {
    await setUserCommands(ctx.api, chatId, lang);
  }

  logEvent("onboarding.completed", { nativeLang: state.nativeLang, learningLangs: state.learningLangs });
}

/**
 * Hand the new account its first week of the top tier.
 *
 * Everything is swallowed: the trial is a gift, not a step, so neither a missing
 * repository (a container assembled without payments) nor a failed write may cost
 * the user their onboarding completion — they simply stay on free. Nothing is
 * reported back, because the screen that announces the gift runs an update later
 * and reads the ledger itself.
 */
async function grantTrialQuietly(ctx: BotContext, userId: number): Promise<void> {
  const subscriptions = ctx.services.subscriptionRepository;
  if (!subscriptions) return;

  // An internal role already bypasses every plan, so a trial row would buy them
  // nothing and would earn them a "your free week is over" message a week later
  // for a week they never had.
  if (ctx.user && isUnlimitedRole(ctx.user.audienceGroup)) return;

  try {
    const grant = await grantOnboardingTrial({ subscriptions, users: ctx.services.userRepository }, userId);
    if (!grant.granted) {
      logEvent("onboarding.trial_not_granted", { reason: grant.reason });
      return;
    }
    // The context was built before this write, so the card rendered by the very
    // next tap would still resolve its locks against the free plan without this.
    if (ctx.user) ctx.user.subscriptionPlan = grant.plan;
    logEvent("onboarding.trial_granted", { plan: grant.plan, days: grant.days });
  } catch (err) {
    logEvent("onboarding.trial_grant_failed", errorFields(err), "error");
  }
}

/** The live trial this account holds, or null — what the closing screen announces. */
async function activeTrial(ctx: BotContext, userId: number): Promise<Subscription | null> {
  try {
    const active = await ctx.services.subscriptionRepository?.findActiveByUser(userId);
    return active && isTrial(active) ? active : null;
  } catch (err) {
    logEvent("onboarding.trial_read_failed", errorFields(err), "warn");
    return null;
  }
}

/**
 * Optional screencast above the instruction screen. Absent asset → nothing is
 * sent and nothing is logged as a failure; a send error (e.g. a stale file_id)
 * is swallowed so it can never block completion.
 */
async function sendScreencast(ctx: BotContext): Promise<void> {
  if (!ONBOARDING_SCREENCAST_FILE_ID) return;
  try {
    await ctx.replyWithAnimation(ONBOARDING_SCREENCAST_FILE_ID);
  } catch (err) {
    logEvent("onboarding.screencast_failed", errorFields(err), "warn");
  }
}

/**
 * Record entry to a screen: persist the furthest step reached and increment the
 * bounded Prometheus counter. The persisted step only ever moves forward, so
 * re-rendering an earlier screen (e.g. re-opening the native picker) cannot
 * rewind the funnel — while the counter records every entry, including repeats.
 */
async function enterStep(ctx: BotContext, state: OnboardingState, step: OnboardingStep): Promise<void> {
  recordOnboardingStep(step, "entered");
  if (step > state.persistedStep) {
    await ctx.services.userRepository.updateOnboardingStep(state.userId, step);
    state.persistedStep = step;
  }
}
