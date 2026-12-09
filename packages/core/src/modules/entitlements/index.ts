export type { Entitlements, FeatureKey, PlanEntitlementConfig, ResolveEntitlementsInput } from "./entitlements.js";
export {
  ALL_FEATURES,
  FEATURE_KEYS,
  FREE_FALLBACK,
  isUnlimitedRole,
  ROLE_ONLY_FEATURES,
  resolveEntitlements,
} from "./entitlements.js";
export type { FeatureAccessDeps } from "./feature-access.js";
export { createFeatureAccess } from "./feature-access.js";
export type { FeatureState } from "./feature-state.js";
export { resolveFeatureStates } from "./feature-state.js";
export type { LimitKind, LimitOffer, LimitOfferPorts } from "./limit-offer.js";
export { limitCopyKeys, limitResetAt, loadLimitOffer } from "./limit-offer.js";
export type { AiCallType, QuotaDecision, QuotaPorts, QuotaServices, QuotaSubject } from "./quota.js";
export {
  AI_CALL_WEIGHTS,
  buildQuotaPorts,
  checkAiQuota,
  checkDailyCeiling,
  checkGrammarCheckDailyQuota,
  checkMentorDailyQuota,
  checkTranslationQuota,
  recordAiUsage,
  resolvePlanLimit,
} from "./quota.js";
