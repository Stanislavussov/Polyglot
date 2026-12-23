import { FEATURE_KEYS, isUnlimitedRole, type User } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import type { WebServices } from "../services.js";
import { hasFeature } from "./learn-shared.js";
import { siteNotice } from "./promo.js";

export async function toMe(services: WebServices, user: User) {
  const [settings, motivation, talk, accessEnding] = await Promise.all([
    services.userRepository.getSettings(user.id),
    services.settings.getMotivationConfig(),
    hasFeature(services, user, FEATURE_KEYS.liveConversation),
    siteNotice(services, user),
  ]);
  return {
    id: user.id,
    username: user.username,
    plan: user.subscriptionPlan,
    onboarded: user.onboarded,
    interfaceLang: settings?.interfaceLang ?? "en",
    // What the shell may offer: a menu item that only opened "not available" or a 403 is left out instead.
    // `talk` is role-gated while live conversation is tested in production (Task 90).
    // `kids` likewise while testers try kids mode with their children.
    features: { progress: motivation.enabled, talk, kids: isUnlimitedRole(user.audienceGroup) },
    accessEnding,
  };
}

export function meRoutes(app: FastifyInstance, services: WebServices): void {
  app.get("/api/me", async (request) => toMe(services, request.learner));
}
