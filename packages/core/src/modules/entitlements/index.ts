export type { Entitlements, FeatureKey, PlanEntitlementConfig, ResolveEntitlementsInput } from "./entitlements.js";
export {
  ALL_FEATURES,
  FEATURE_KEYS,
  FREE_FALLBACK,
  isUnlimitedRole,
  PLAN_FEATURES,
  resolveEntitlements,
} from "./entitlements.js";
export type { FeatureAccessDeps } from "./feature-access.js";
export { createFeatureAccess } from "./feature-access.js";
export {
  DEFAULT_FEATURE_SWITCHES,
  type FeatureGroups,
  type FeatureSwitches,
  groupOf,
  isRoleGroup,
  isSwitchedOff,
  planReaches,
  type SignInSwitch,
  withSwitches,
} from "./feature-groups.js";
export { resolveFeatureStates } from "./feature-state.js";
export { learnerDay, moveToTimezone } from "./learner-day.js";
export type { AccessId, FeatureState, GroupedFeatureId, PaidFeatureId } from "./paid-features.js";
export {
  ADMIN_GROUP,
  GROUPED_FEATURE_IDS,
  groupedFeatureLabel,
  isGroupedFeatureId,
  OFF_GROUP,
  PAID_FEATURE_IDS,
  TESTER_GROUP,
} from "./paid-features.js";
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
