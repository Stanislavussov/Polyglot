import { FEATURE_KEYS, type User } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import type { WebServices } from "../services.js";
import { hasFeature } from "./learn-shared.js";

export async function toMe(services: WebServices, user: User) {
  const [settings, talk] = await Promise.all([
    services.userRepository.getSettings(user.id),
    hasFeature(services, user, FEATURE_KEYS.liveConversation),
  ]);
  return {
    id: user.id,
    username: user.username,
    plan: user.subscriptionPlan,
    onboarded: user.onboarded,
    interfaceLang: settings?.interfaceLang ?? "en",
    /** Live conversation and the mistakes dashboard; role-gated while tested in production (Task 88). */
    talk,
  };
}

export function meRoutes(app: FastifyInstance, services: WebServices): void {
  app.get("/api/me", async (request) => toMe(services, request.learner));
}
