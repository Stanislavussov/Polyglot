import { canReadReleaseNotes, FEATURE_KEYS, type User } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import type { WebServices } from "../services.js";
import { hasFeature } from "./learn-shared.js";

export async function toMe(services: WebServices, user: User) {
  const [settings, motivation, talk] = await Promise.all([
    services.userRepository.getSettings(user.id),
    services.settings.getMotivationConfig(),
    hasFeature(services, user, FEATURE_KEYS.liveConversation),
  ]);
  return {
    id: user.id,
    username: user.username,
    plan: user.subscriptionPlan,
    onboarded: user.onboarded,
    interfaceLang: settings?.interfaceLang ?? "en",
    // What the shell may offer: a menu item that only opened "not available" or a 403 is left out instead.
    // `talk` is role-gated while live conversation is tested in production (Task 90).
    features: { changes: canReadReleaseNotes(user.audienceGroup), progress: motivation.enabled, talk },
  };
}

export function meRoutes(app: FastifyInstance, services: WebServices): void {
  app.get("/api/me", async (request) => toMe(services, request.learner));
}
