import type { FeatureAccessPort } from "../../ports/feature-access.port.js";
import { FEATURE_KEYS } from "../entitlements/entitlements.js";

/** The paid parts of the extension's card. */
const PAID_ON_CARD = [FEATURE_KEYS.etymology, FEATURE_KEYS.pronunciation];

/**
 * Access as the extension sees it: whoever had the extension opened has its paid parts there.
 * The bot and the website never ask through this, so the same features stay paid in them.
 */
export function extensionAccess(access: FeatureAccessPort): FeatureAccessPort {
  const listFeatures: FeatureAccessPort["listFeatures"] = async (subject) => {
    const features = await access.listFeatures(subject);
    return features.has(FEATURE_KEYS.extension) ? new Set([...features, ...PAID_ON_CARD]) : features;
  };
  return {
    listFeatures,
    listPlanFeatures: (plan) => access.listPlanFeatures(plan),
    async checkFeatureAccess(subject, feature) {
      const hasAccess = (await listFeatures(subject)).has(feature);
      return hasAccess ? { hasAccess } : { hasAccess, reason: "requires_upgrade" };
    },
  };
}
