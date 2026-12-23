import { ensureLearnerProfile, FEATURE_KEYS, type User } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import type { WebServices } from "../services.js";
import { hasFeature } from "./learn-shared.js";
import { siteNotice } from "./promo.js";
import { countNewWords } from "./shared-words.js";

export async function toMe(services: WebServices, user: User) {
  const [settings, motivation, talk, accessEnding, friendRequests, newWords, dictionaryInvites] = await Promise.all([
    services.userRepository.getSettings(user.id),
    services.settings.getMotivationConfig(),
    hasFeature(services, user, FEATURE_KEYS.liveConversation),
    siteNotice(services, user),
    services.friendRepository.countIncoming(user.id),
    countNewWords(services, user.id),
    services.sharedDictionaryRepository.invitations(user.id),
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
    // `talk` is role-gated while live conversation is tested in production (Task 90).
    features: { progress: motivation.enabled, talk },
    accessEnding,
    /** Nickname and monster; null until onboarding is done. */
    profile,
    /** People who wait for this learner's yes. */
    friendRequests,
    /** Words friends sent that this learner has not seen. */
    newWords,
    /** Shared dictionaries that wait for this learner's yes. */
    dictionaryInvites: dictionaryInvites.length,
  };
}

export function meRoutes(app: FastifyInstance, services: WebServices): void {
  app.get("/api/me", async (request) => toMe(services, request.learner));
}
