import { canUseTestAccounts, ensureLearnerProfile, FEATURE_KEYS, type User } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import type { WebApiConfig } from "../config.js";
import type { WebServices } from "../services.js";
import { hasFeature } from "./learn-shared.js";
import { paidAccess } from "./paid-access.js";
import { friendCounts } from "./shared-words.js";

type PanelConfig = Pick<WebApiConfig, "adminPanelUrl">;

export async function toMe(services: WebServices, user: User, { adminPanelUrl }: PanelConfig) {
  const [settings, motivation, talk, liveTalk, counts, showsProgress, access] = await Promise.all([
    services.userRepository.getSettings(user.id),
    services.settings.getMotivationConfig(),
    hasFeature(services, user, FEATURE_KEYS.liveConversation),
    hasFeature(services, user, FEATURE_KEYS.liveTalk),
    friendCounts(services, user.id),
    services.learnerProfileRepository.showsProgress(user.id),
    paidAccess(services, user),
  ]);
  const interfaceLang = settings?.interfaceLang ?? "en";
  // Not before onboarding: the language chosen there is the language of the name.
  const profile = user.onboarded
    ? await ensureLearnerProfile(services.learnerProfileRepository, user.id, interfaceLang, Math.random)
    : null;
  return {
    id: user.id,
    username: user.username,
    plan: user.subscriptionPlan,
    onboarded: user.onboarded,
    interfaceLang,
    // What the shell may offer: a menu item that only opened "not available" or a 403 is left out instead.
    // `talk` is lessons and mistakes, for testers and the admin; `liveTalk` is the talk with the tutor, the admin's alone.
    features: { progress: motivation.enabled, talk, liveTalk, testAccounts: canUseTestAccounts(user) },
    /** Only an address: the panel has a sign-in of its own, so this opens nothing by itself. */
    adminPanelUrl: user.audienceGroup === "admin" ? adminPanelUrl : null,
    /** Every paid feature by id; the routes re-check, this only draws the locks. */
    access,
    /** Nickname and monster; null until onboarding is done. */
    profile,
    /** Whether friends may see how this learner is doing. */
    showsProgress,
    ...counts,
  };
}

export function meRoutes(app: FastifyInstance, services: WebServices, config: PanelConfig): void {
  app.get("/api/me", async (request) => ({
    ...(await toMe(services, request.learner, config)),
    testAccount: request.testOwnerId !== null,
  }));
}
