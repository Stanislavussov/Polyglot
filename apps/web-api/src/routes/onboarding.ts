import {
  dealFirstWords,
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
import { audioAccess } from "./card-audio.js";
import { saveNamedStarter } from "./starter-word.js";
import { offerBody, offerFor } from "./welcome-offer.js";

// Step numbers are the bot's `users.onboarding_step` storage contract (ONBOARDING_STEPS in apps/bot/src/onboarding),
// never renumbered. "demo" is what the newcomer tries: a card in the bot, the first words of the games here.
const STEPS = { native: 1, languages: 2, demo: 3 } as const;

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

export function onboardingRoutes(app: FastifyInstance, services: WebServices): void {
  app.get("/api/onboarding", async (request) => {
    const user = request.learner;
    // A page opened before the games came still reads the two lists.
    return { onboarded: user.onboarded, step: user.onboardingStep, hookWords: {}, demoCards: [] };
  });

  // Routes of their own, not the games': onboarding goes on whichever games are open to the learner.
  app.get("/api/onboarding/words", async (request) => {
    const user = request.learner;
    const [settings, levels, audio] = await Promise.all([
      services.userRepository.getSettings(user.id),
      services.userRepository.getLanguageLevels(user.id),
      audioAccess(services, user),
    ]);
    const nativeLang = settings?.nativeLang ?? "";
    const learningLangs = (settings?.learningLangs ?? []).filter((lang) => lang !== nativeLang);
    const words = dealFirstWords({ nativeLang, learningLangs, levels, seed: String(user.id) });
    logEvent("onboarding.words_dealt", { words: words?.feed.items.length ?? 0, learningLangs, surface: "web" });
    return { words, audio };
  });

  app.post("/api/onboarding/words", async (request, reply) => {
    const saved = await saveNamedStarter(services, request.learner, request.body);
    if (!saved) return reply.status(404).send({ code: "not_found" });
    logEvent("onboarding.word_saved", { ...saved, surface: "web" });
    return { entryId: saved.entryId };
  });

  app.post("/api/onboarding/step", async (request, reply) => {
    const parsed = stepSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_step" });
    const user = request.learner;
    if (user.onboarded) return reply.status(204).send();
    await services.userRepository.updateOnboardingStep(user.id, STEPS[parsed.data.step]);
    // Granted as the games open, as the bot does with its demo card: the first words are already said aloud.
    if (parsed.data.step === "demo") await grantTrialQuietly(services, user);
    logEvent("onboarding.screen_rendered", { step: STEPS[parsed.data.step], surface: "web" });
    return reply.status(204).send();
  });

  app.post("/api/onboarding/complete", async (request, reply) => {
    let user = request.learner;
    const quick = completeSchema.safeParse(request.body ?? {}).data?.quick ?? false;
    const settings = await services.userRepository.getSettings(user.id);
    // Without languages the translator has nothing to translate into; the page sends the learner back a step.
    if (!user.onboarded && (!settings?.nativeLang || (settings.learningLangs ?? []).length === 0)) {
      return reply.status(409).send({ code: "languages_missing" });
    }
    if (!user.onboarded) {
      // A friend's guest never opens the games, where the others get it.
      if (quick) await grantTrialQuietly(services, user);
      user = await services.userRepository.markOnboarded(user.id, quick ? SETUP_LEFT_STEP : SETUP_DONE_STEP);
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
    const [active, offer] = await Promise.all([
      services.subscriptionRepository?.findActiveByUser(user.id).catch(() => null),
      offerFor(services, user).catch(() => null),
    ]);
    if (offer) logEvent("onboarding.offer_shown", { plan: offer.plan, quick, surface: "web" });
    return {
      trial:
        active && isTrial(active)
          ? { days: TRIAL_DAYS, words: TRIAL_EXTENSION_WORDS, extraDays: TRIAL_EXTENSION_DAYS }
          : null,
      offer: await offerBody(services, offer),
    };
  });
}
