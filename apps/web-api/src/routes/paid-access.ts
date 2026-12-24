import {
  defaultFeatureAccess,
  FEATURE_KEYS,
  type FeatureState,
  PAID_FEATURE_IDS,
  type PaidFeatureId,
  resolveEntitlements,
  resolveFeatureStates,
  type User,
} from "@polyglot/core";
import type { WebServices } from "../services.js";

/** What each paid button may do for this learner, so a locked one says so before it is pressed. */
export async function paidAccess(services: WebServices, user: User): Promise<Record<PaidFeatureId, FeatureState>> {
  const [tts, stt, planConfig] = await Promise.all([
    services.settings.getTtsConfig(),
    services.settings.getSttConfig(),
    services.settings.getPlanLimit(user.subscriptionPlan),
  ]);
  const off = new Set<string>();
  if (!tts.enabled || !tts.modelId) off.add(FEATURE_KEYS.pronunciation);
  if (!stt.enabled || !stt.modelId.trim()) off.add(FEATURE_KEYS.voiceInput);
  const states = await resolveFeatureStates(
    services.featureAccess ?? defaultFeatureAccess,
    user,
    PAID_FEATURE_IDS,
    off,
  );
  // Video is an allowance of the plan, not a key in its feature set. A spent allowance is not a lock: it comes back.
  const { video } = resolveEntitlements({
    audienceGroup: user.audienceGroup,
    plan: user.subscriptionPlan,
    planConfig,
    planFeatures: [],
  });
  states.set("video", video.window === "none" || video.limit === 0 ? "locked" : "ok");
  return Object.fromEntries(states) as Record<PaidFeatureId, FeatureState>;
}
