import { defaultFeatureAccess, PAID_FEATURE_IDS, type User, type WelcomeOffer, welcomeOffer } from "@polyglot/core";
import type { WebServices } from "../services.js";

/** What this learner may buy for less today; null when there is no card checkout to buy it through. */
export async function offerFor(services: WebServices, user: User): Promise<WelcomeOffer | null> {
  if (!services.hostedCheckout || !user.onboardedAt) return null;
  const [catalog, active, settings] = await Promise.all([
    services.settings.getPlanLimits(),
    services.subscriptionRepository?.findActiveByUser(user.id) ?? null,
    services.userRepository.getSettings(user.id),
  ]);
  return welcomeOffer({ user, active, catalog, timezone: settings?.timezone ?? "UTC", now: new Date() });
}

export async function offerBody(services: WebServices, offer: WelcomeOffer | null) {
  if (!offer) return null;
  const included = await (services.featureAccess ?? defaultFeatureAccess).listPlanFeatures(offer.plan);
  return {
    ...offer,
    endsAt: offer.endsAt.toISOString(),
    /** What the plan sells, for a screen that has no table of plans. */
    features: PAID_FEATURE_IDS.filter((id) => id !== "video" && included.has(id)),
    /** false = the shop cannot charge a card again, so the month simply ends. */
    renews: services.hostedCheckout?.renews ?? false,
  };
}
