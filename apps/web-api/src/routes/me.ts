import {
  type AccessId,
  canUseTestAccounts,
  ensureLearnerProfile,
  errorFields,
  type FeatureState,
  firstStepsFor,
  grantStudyRewards,
  installOfferDue,
  logEvent,
  type User,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import type { WebApiConfig } from "../config.js";
import type { WebServices } from "../services.js";
import { learnerZone } from "./learn-shared.js";
import { paidAccess } from "./paid-access.js";
import { friendCounts } from "./shared-words.js";

type PanelConfig = Pick<WebApiConfig, "adminPanelUrl">;

/**
 * The newcomer's list with what they have already done, on the site, in the bot or in the extension. Null for a step:
 * this learner cannot take it, so it is not listed.
 */
async function firstSteps(services: WebServices, user: User, access: Record<AccessId, FeatureState>, now: Date) {
  const steps = firstStepsFor(user, now);
  if (!steps) return null;
  if (access.pick !== "ok") return { ...steps, picked: null };
  const sets = await services.productEventRepository.countForUser(
    user.id,
    "practice.finished",
    ["pick", "bot.pick"],
    user.createdAt,
  );
  return { ...steps, picked: sets > 0 };
}

export async function toMe(services: WebServices, user: User, { adminPanelUrl }: PanelConfig) {
  const [settings, motivation, counts, showsProgress, access, plan] = await Promise.all([
    services.userRepository.getSettings(user.id),
    services.settings.getMotivationConfig(),
    friendCounts(services, user.id),
    services.learnerProfileRepository.showsProgress(user.id),
    paidAccess(services, user),
    services.settings.getPlanLimit(user.subscriptionPlan),
  ]);
  const interfaceLang = settings?.interfaceLang ?? "en";
  // Not before onboarding: the language chosen there is the language of the name.
  const profile = user.onboarded
    ? await ensureLearnerProfile(services.learnerProfileRepository, user.id, interfaceLang, Math.random)
    : null;
  const now = new Date();
  const learnsByPath = settings?.learnsByPath ?? null;
  // The level is asked for the Path: whoever studies without it is not asked.
  const canPlan = access.path === "ok" || access.shortRoute === "ok";
  const canTestLevel = canPlan && learnsByPath !== false;
  const [steps, levels, plans] = await Promise.all([
    firstSteps(services, user, access, now),
    canTestLevel ? services.placementRepository.latest(user.id) : [],
    canTestLevel && firstStepsFor(user, now) ? services.learningPathRepository.list(user.id) : [],
  ]);
  return {
    id: user.id,
    username: user.username,
    plan: user.subscriptionPlan,
    /** As the plan page calls it: the name is the admin panel's to change. */
    planLabel: plan?.label ?? user.subscriptionPlan,
    onboarded: user.onboarded,
    interfaceLang,
    /** The short list for a newcomer; null when it has no reason to be there. */
    firstSteps: steps && {
      ...steps,
      levelTested: canTestLevel ? levels.length > 0 : null,
      // Chosen, or already followed: a plan is stored once a stage of it is opened or its pace set.
      planBegun: canPlan ? learnsByPath !== null || plans.length > 0 : null,
    },
    /** Old enough an account to be offered the app. */
    installOfferDue: installOfferDue(user, now),
    // What the shell may offer: a menu item that only opened "not available" or a 403 is left out instead.
    features: { progress: motivation.enabled, testAccounts: canUseTestAccounts(user) },
    /** Only an address: the panel has a sign-in of its own, so this opens nothing by itself. */
    adminPanelUrl: user.audienceGroup === "admin" ? adminPanelUrl : null,
    /** Every paid feature, game and activity by id; the routes re-check, this only draws the locks. */
    access,
    /** The start page invites to the level test until it is taken once. */
    offersLevelTest: canTestLevel && levels.length === 0,
    /** Studies by the Path or without it; null until they choose. */
    learnsByPath,
    /** What they want to get better at on the Path. */
    learningTopics: settings?.learningTopics ?? [],
    /** Nickname and monster; null until onboarding is done. */
    profile,
    /** Whether friends may see how this learner is doing. */
    showsProgress,
    ...counts,
  };
}

/** Never throws: without a reward the learner still gets the site. */
async function morningRewards(services: WebServices, userId: number, query: unknown): Promise<void> {
  try {
    const settings = await services.userRepository.getSettings(userId);
    const fresh = await grantStudyRewards(services, userId, learnerZone(settings?.timezone, query), new Date());
    if (fresh.length > 0) logEvent("study.reward_earned", { userId, rewards: fresh.join(",") });
  } catch (error) {
    logEvent("study.reward_failed", { userId, ...errorFields(error) }, "error");
  }
}

export function meRoutes(app: FastifyInstance, services: WebServices, config: PanelConfig): void {
  app.get("/api/me", async (request) => {
    // First: what is granted now is in the answer.
    await morningRewards(services, request.learner.id, request.query);
    return { ...(await toMe(services, request.learner, config)), testAccount: request.testOwnerId !== null };
  });
}
