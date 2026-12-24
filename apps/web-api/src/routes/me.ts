import { canUseTestAccounts, ensureLearnerProfile, FEATURE_KEYS, type User } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import type { WebServices } from "../services.js";
import { hasFeature } from "./learn-shared.js";
import { paidAccess } from "./paid-access.js";
import { countNewWords } from "./shared-words.js";

export async function toMe(services: WebServices, user: User) {
  const [settings, motivation, talk, liveTalk, friendRequests, newWords, dictionaryInvites, showsProgress, access] =
    await Promise.all([
      services.userRepository.getSettings(user.id),
      services.settings.getMotivationConfig(),
      hasFeature(services, user, FEATURE_KEYS.liveConversation),
      hasFeature(services, user, FEATURE_KEYS.liveTalk),
      services.friendRepository.countIncoming(user.id),
      countNewWords(services, user.id),
      services.sharedDictionaryRepository.invitations(user.id),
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
    /** Every paid feature by id; the routes re-check, this only draws the locks. */
    access,
    /** Nickname and monster; null until onboarding is done. */
    profile,
    /** Whether friends may see how this learner is doing. */
    showsProgress,
    /** People who wait for this learner's yes. */
    friendRequests,
    /** Words friends sent that this learner has not seen. */
    newWords,
    /** Shared dictionaries that wait for this learner's yes. */
    dictionaryInvites: dictionaryInvites.length,
  };
}

export function meRoutes(app: FastifyInstance, services: WebServices): void {
  app.get("/api/me", async (request) => ({
    ...(await toMe(services, request.learner)),
    testAccount: request.testOwnerId !== null,
  }));
}
