import {
  demoWordCard,
  errorFields,
  grantOnboardingTrial,
  isTrial,
  isUnlimitedRole,
  logEvent,
  SETUP_DONE_STEP,
  SETUP_LEFT_STEP,
  TRIAL_DAYS,
  TRIAL_EXTENSION_DAYS,
  TRIAL_EXTENSION_WORDS,
  type User,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { learnerCardContext, templateFields, wordCardBody } from "./translate.js";

// The bot's onboarding (apps/bot/src/onboarding): native language, learning languages,
// a demo card, then done. Step numbers are the bot's
// `users.onboarding_step` storage contract (ONBOARDING_STEPS), never renumbered.
const STEPS = { native: 1, languages: 2, demo: 3 } as const;
// As many as the page shows (DEMO_WORD_LIMIT): a signed card is several kilobytes, none is sent for nothing.
const DEMO_WORDS = 6;

/** `quick`: came by a friend's link and answered only what the word needs; the rest waits in the first steps. */
const completeSchema = z.object({ quick: z.boolean().optional() });
const stepSchema = z.object({ step: z.enum(["native", "languages", "demo"]) });

// A gift, not a step: a failure leaves the learner on free and onboarding goes on, as in the bot.
async function grantTrialQuietly(services: WebServices, user: User): Promise<void> {
  const subscriptions = services.subscriptionRepository;
  if (!subscriptions || isUnlimitedRole(user.audienceGroup)) return;
  try {
    const grant = await grantOnboardingTrial({ subscriptions, users: services.userRepository }, user.id);
    if (grant.granted) logEvent("onboarding.trial_granted", { plan: grant.plan, days: grant.days, surface: "web" });
    else logEvent("onboarding.trial_not_granted", { reason: grant.reason, surface: "web" });
  } catch (err) {
    logEvent("onboarding.trial_grant_failed", { ...errorFields(err), surface: "web" }, "error");
  }
}

/** The demo words of the languages they study, in turn order, and each word's card, ready to open. */
async function demo(services: WebServices, saveSecret: string, user: User) {
  const settings = await services.userRepository.getSettings(user.id);
  const nativeLang = settings?.nativeLang ?? null;
  const learningLangs = (settings?.learningLangs ?? []).filter((lang) => lang !== nativeLang);
  if (nativeLang === null || learningLangs.length === 0) return { hookWords: {}, demoCards: [] };
  const perLang = Math.ceil(DEMO_WORDS / learningLangs.length);
  const prepared = await services.onboardingDemoWordRepository.listByLangs(learningLangs);
  const byLang = learningLangs.map((lang) => prepared.filter((word) => word.sourceLang === lang).slice(0, perLang));
  const [learner, fields] = await Promise.all([learnerCardContext(services, user), templateFields(services, user.id)]);
  const cards = await Promise.all(
    byLang.flat().map(async (word) => {
      const output = demoWordCard(word, nativeLang, learningLangs);
      if (!output) return null;
      const card = { output, inputType: word.inputType, targetLangs: Object.keys(output.translations) };
      return wordCardBody(services, saveSecret, learner, fields, card);
    }),
  );
  return {
    hookWords: Object.fromEntries(learningLangs.map((lang, i) => [lang, (byLang[i] ?? []).map((w) => w.headword)])),
    // Shown the moment a word is tapped; a word without one is translated live.
    demoCards: cards.filter((card) => card !== null),
  };
}

export function onboardingRoutes(app: FastifyInstance, services: WebServices, saveSecret: string): void {
  app.get("/api/onboarding", async (request) => {
    const user = request.learner;
    return { onboarded: user.onboarded, step: user.onboardingStep, ...(await demo(services, saveSecret, user)) };
  });

  app.post("/api/onboarding/step", async (request, reply) => {
    const parsed = stepSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_step" });
    const user = request.learner;
    if (user.onboarded) return reply.status(204).send();
    await services.userRepository.updateOnboardingStep(user.id, STEPS[parsed.data.step]);
    // The bot grants the trial as the demo screen opens, so the demo card already shows Pro.
    if (parsed.data.step === "demo") await grantTrialQuietly(services, user);
    logEvent("onboarding.screen_rendered", { step: STEPS[parsed.data.step], surface: "web" });
    return reply.status(204).send();
  });

  app.post("/api/onboarding/complete", async (request, reply) => {
    const user = request.learner;
    const quick = completeSchema.safeParse(request.body ?? {}).data?.quick ?? false;
    const settings = await services.userRepository.getSettings(user.id);
    // Without languages the translator has nothing to translate into; the page sends the learner back a step.
    if (!user.onboarded && (!settings?.nativeLang || (settings.learningLangs ?? []).length === 0)) {
      return reply.status(409).send({ code: "languages_missing" });
    }
    if (!user.onboarded) {
      // They never open the demo, where the others get it.
      if (quick) await grantTrialQuietly(services, user);
      await services.userRepository.markOnboarded(user.id, quick ? SETUP_LEFT_STEP : SETUP_DONE_STEP);
      logEvent("onboarding.completed", {
        nativeLang: settings?.nativeLang,
        learningLangs: settings?.learningLangs,
        surface: "web",
        quick,
      });
    } else if (!quick && user.onboardingStep === SETUP_LEFT_STEP) {
      await services.userRepository.updateOnboardingStep(user.id, SETUP_DONE_STEP);
      logEvent("onboarding.setup_finished", { learningLangs: settings?.learningLangs, surface: "web" });
    }
    const active = await services.subscriptionRepository?.findActiveByUser(user.id).catch(() => null);
    return {
      trial:
        active && isTrial(active)
          ? { days: TRIAL_DAYS, words: TRIAL_EXTENSION_WORDS, extraDays: TRIAL_EXTENSION_DAYS }
          : null,
    };
  });
}
