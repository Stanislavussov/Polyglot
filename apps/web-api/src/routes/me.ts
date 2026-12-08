import { canReadReleaseNotes, type User } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import type { WebServices } from "../services.js";

export async function toMe(services: WebServices, user: User) {
  const [settings, motivation] = await Promise.all([
    services.userRepository.getSettings(user.id),
    services.settings.getMotivationConfig(),
  ]);
  return {
    id: user.id,
    username: user.username,
    plan: user.subscriptionPlan,
    onboarded: user.onboarded,
    interfaceLang: settings?.interfaceLang ?? "en",
    // What the shell may offer: a menu item that only opened "not available" or a 403 is left out instead.
    features: { changes: canReadReleaseNotes(user.audienceGroup), progress: motivation.enabled },
  };
}

export function meRoutes(app: FastifyInstance, services: WebServices): void {
  app.get("/api/me", async (request) => toMe(services, request.learner));
}
