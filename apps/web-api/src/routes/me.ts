import { FEATURE_KEYS, isUnlimitedRole, type User } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import type { WebServices } from "../services.js";
import { hasFeature } from "./learn-shared.js";
import { siteNotice } from "./promo.js";

export async function toMe(services: WebServices, user: User) {
  const [settings, motivation, talk, liveTalk, accessEnding] = await Promise.all([
    services.userRepository.getSettings(user.id),
    services.settings.getMotivationConfig(),
    hasFeature(services, user, FEATURE_KEYS.liveConversation),
    hasFeature(services, user, FEATURE_KEYS.liveTalk),
    siteNotice(services, user),
  ]);
  return {
    id: user.id,
    username: user.username,
    plan: user.subscriptionPlan,
    onboarded: user.onboarded,
    interfaceLang: settings?.interfaceLang ?? "en",
    // What the shell may offer: a menu item that only opened "not available" or a 403 is left out instead.
    // `talk` is lessons and mistakes, for testers and the admin; `liveTalk` is the talk with the tutor, the admin's alone.
    // `kids` is for both while testers try it with their children.
    features: { progress: motivation.enabled, talk, liveTalk, kids: isUnlimitedRole(user.audienceGroup) },
    accessEnding,
  };
}

export function meRoutes(app: FastifyInstance, services: WebServices): void {
  app.get("/api/me", async (request) => toMe(services, request.learner));
}
