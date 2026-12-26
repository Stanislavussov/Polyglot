import * as schema from "./schema.js";

export type { CachedLanguage } from "@polyglot/core";
// Database connection — extracted to connection.ts to avoid circular deps
export type { Db } from "./connection.js";
export { closeDb, getDb, pingDatabase } from "./connection.js";
export { createContextLookup } from "./context-lookup.js";
export type { DefaultDictionaryNameBackfillResult } from "./default-dictionary-name-backfill.js";
export { runDefaultDictionaryNameBackfill } from "./default-dictionary-name-backfill.js";
export type { UserResetIdentifier, UserResetResult } from "./dev-user-reset.js";
export { formatUserResetIdentifier, parseUserResetIdentifiers, resetUsers } from "./dev-user-reset.js";
// Language cache — loaded from DB, serves all language metadata
export {
  getAllLangs,
  getLang,
  getLangDisplay,
  getLangFlag,
  getLangName,
  getLangNativeName,
  getSupportedLangs,
  isKnownLang,
  isLanguageCacheLoaded,
  loadLanguageCache,
  normalizeToIso1,
} from "./language-cache.js";
export type { MomentumBackfillOptions, MomentumBackfillResult } from "./momentum-backfill.js";
export { runMomentumBackfill } from "./momentum-backfill.js";
export type { AdminUser } from "./repositories/admin-user.repository.js";
export { adminUserRepository } from "./repositories/admin-user.repository.js";
export type { AIModelRow } from "./repositories/ai-model.repository.js";
export { aiModelRepository } from "./repositories/ai-model.repository.js";
export type { AIRequestLatencySummary } from "./repositories/ai-request-latency.repository.js";
export { aiRequestLatencyRepository } from "./repositories/ai-request-latency.repository.js";
export { articleVocabularyRepository } from "./repositories/article-vocabulary.repository.js";
export type { StoredBotSession } from "./repositories/bot-session.repository.js";
export { BOT_SESSION_VERSION, botSessionRepository } from "./repositories/bot-session.repository.js";
export { cardTemplateRepository } from "./repositories/card-template.repository.js";
export { climbCompanionRepository } from "./repositories/climb-companion.repository.js";
export { conversationRepository } from "./repositories/conversation.repository.js";
export type {
  DictionaryLookupLogList,
  DictionaryLookupLogRow,
  DictionaryLookupSummary,
  RecordDictionaryLookupLogInput,
} from "./repositories/dictionary-lookup-log.repository.js";
export { dictionaryLookupLogRepository } from "./repositories/dictionary-lookup-log.repository.js";
export { extensionConnectionRepository } from "./repositories/extension-connection.repository.js";
export type {
  FeatureStatsFilter,
  FeatureStatsOverview,
  FeatureStatsRow,
  FeatureStatsSlices,
  PersonSpending,
} from "./repositories/feature-stats.repository.js";
export { emptyFeatureStats, featureStatsRepository, UNATTRIBUTED } from "./repositories/feature-stats.repository.js";
export { friendRepository } from "./repositories/friend.repository.js";
export {
  backfillGrammarCheckLimits,
  GRAMMAR_CHECK_LIMIT_UNSET,
  type GrammarCheckLimitBackfill,
} from "./repositories/grammar-check-limit-backfill.js";
export { identityRepository } from "./repositories/identity.repository.js";
export type {
  Language,
  NewLanguage,
} from "./repositories/language.repository.js";
export { languageRepository } from "./repositories/language.repository.js";
export type {
  LanguageDetectionDaySummary,
  LanguageDetectionOutcomeSummary,
  RecordLanguageDetectionEventInput,
} from "./repositories/language-detection.repository.js";
export { languageDetectionRepository } from "./repositories/language-detection.repository.js";
export { learnerProfileRepository } from "./repositories/learner-profile.repository.js";
export { learningMistakeRepository } from "./repositories/learning-mistake.repository.js";
export { learningPathRepository } from "./repositories/learning-path.repository.js";
export { lookupHistoryRepository } from "./repositories/lookup-history.repository.js";
export { lookupSectionsRepository } from "./repositories/lookup-sections.repository.js";
export { mentorMessageRepository } from "./repositories/mentor-message.repository.js";
export { momentumRepository } from "./repositories/momentum.repository.js";
export {
  findRepairableNativeTranslations,
  type RepairableNativeTranslation,
  restoreNativeTranslations,
} from "./repositories/native-translation-repair.js";
export {
  DEFAULT_NOTIFICATION_TIME,
  DEFAULT_NOTIFICATION_TYPE,
  formatNotificationTime,
  getLocalMinutes,
  isNotificationDue,
  NOTIFICATION_TYPES,
  notificationRepository,
  parseNotificationMinutes,
} from "./repositories/notification.repository.js";
export type {
  NotificationDeliveryListFilters,
  NotificationDeliveryListItem,
  NotificationDeliveryListResult,
  RecordNotificationDeliveryInput,
} from "./repositories/notification-delivery.repository.js";
export { notificationDeliveryRepository } from "./repositories/notification-delivery.repository.js";
export { notificationTemplateRepository } from "./repositories/notification-template.repository.js";
export type {
  OnboardingDemoCardCounts,
  OnboardingDemoCardListFilters,
  OnboardingDemoCardListResult,
  UpsertOnboardingDemoCardInput,
} from "./repositories/onboarding-demo-card.repository.js";
export { onboardingDemoCardRepository } from "./repositories/onboarding-demo-card.repository.js";
export { onboardingDemoWordRepository } from "./repositories/onboarding-demo-word.repository.js";
export { passkeyRepository } from "./repositories/passkey.repository.js";
export { pathJournalRepository } from "./repositories/path-journal.repository.js";
export { paymentRepository } from "./repositories/payment.repository.js";
export { placementRepository } from "./repositories/placement.repository.js";
export { planFeatureAccessRepository } from "./repositories/plan-feature-access.repository.js";
export { practiceStatsRepository } from "./repositories/practice-stats.repository.js";
export type {
  ProductEventBreakdownRow,
  ProductEventDayRow,
  ProductFunnelStep,
} from "./repositories/product-event.repository.js";
export { productEventRepository } from "./repositories/product-event.repository.js";
export { progressRepository } from "./repositories/progress.repository.js";
export type { PromoCodeInput, PromoCodeSummary } from "./repositories/promo.repository.js";
export { promoRepository } from "./repositories/promo.repository.js";
export { pushSubscriptionRepository } from "./repositories/push-subscription.repository.js";
export { quickDetailRepository } from "./repositories/quick-detail.repository.js";
export { quickTranslationRepository } from "./repositories/quick-translation.repository.js";
export type { RateLimitPlan } from "./repositories/rate-limit-plan.repository.js";
export { rateLimitPlanRepository } from "./repositories/rate-limit-plan.repository.js";
export type {
  EnqueueReleaseAnnouncementInput,
  ReleaseAnnouncementJob,
  ReleaseAnnouncementJobNote,
} from "./repositories/release-announcement-job.repository.js";
export { releaseAnnouncementJobRepository } from "./repositories/release-announcement-job.repository.js";
export { reportedIssueRepository } from "./repositories/reported-issue.repository.js";
export type {
  RecordRequestTimingInput,
  RequestTimingModelSummary,
  RequestTimingSegmentSummary,
} from "./repositories/request-timing.repository.js";
export { requestTimingRepository } from "./repositories/request-timing.repository.js";
export { rewardRepository } from "./repositories/reward.repository.js";
export { deleteSelfLanguageTranslations } from "./repositories/self-language-translation-repair.js";
export { sharedDictionaryRepository } from "./repositories/shared-dictionary.repository.js";
export { sharedWordRepository } from "./repositories/shared-word.repository.js";
export type { AdminOverviewStats } from "./repositories/stats.repository.js";
export { statsRepository } from "./repositories/stats.repository.js";
export { studyContentRepository } from "./repositories/study-content.repository.js";
export { studyDayRepository } from "./repositories/study-day.repository.js";
export { studyProgressRepository } from "./repositories/study-progress.repository.js";
export type {
  CreateSubscriptionInput,
  Subscription,
  SubscriptionStatus,
} from "./repositories/subscription.repository.js";
export { subscriptionRepository } from "./repositories/subscription.repository.js";
export { systemSettingsRepository } from "./repositories/system-settings.repository.js";
export { testAccountRepository } from "./repositories/test-account.repository.js";
export type {
  NewTopicTranslation,
  TopicTranslation,
} from "./repositories/topic.repository.js";
export { topicRepository } from "./repositories/topic.repository.js";
export type { PresetConfig, TranslationPreset } from "./repositories/translation-preset.repository.js";
export { translationPresetRepository } from "./repositories/translation-preset.repository.js";
export type { TranslationRequest } from "./repositories/translation-request.repository.js";
export { translationRequestRepository } from "./repositories/translation-request.repository.js";
export type { SavedTranslationTemplate } from "./repositories/translation-template.repository.js";
export { translationTemplateRepository } from "./repositories/translation-template.repository.js";
export { ttsCacheRepository } from "./repositories/tts-cache.repository.js";
export type {
  AudienceGroup,
  NewUser,
  SubscriptionPlan,
  User,
  UserLanguageSettings,
} from "./repositories/user.repository.js";
// Re-export repositories and types
export {
  AUDIENCE_GROUPS,
  isAudienceGroup,
  MAX_LEARNING_LANGS,
  userRepository,
} from "./repositories/user.repository.js";
export type { UserRequestCountRow } from "./repositories/user-request-count.repository.js";
export { userRequestCountRepository } from "./repositories/user-request-count.repository.js";
export { videoFeedbackRepository } from "./repositories/video-feedback.repository.js";
export type {
  CreateVideoProcessInput,
  SaveVideoPhraseInput,
} from "./repositories/video-vocabulary.repository.js";
export { videoVocabularyRepository } from "./repositories/video-vocabulary.repository.js";
export type {
  CreateVocabularyInput,
  UpdateTranslationData,
  VocabTranslationDetails,
  VocabularyEntry,
  VocabularyEntryWithTranslations,
  VocabularyTranslation,
} from "./repositories/vocabulary.repository.js";
export { vocabularyRepository } from "./repositories/vocabulary.repository.js";
export type {
  VocabularyDictionary,
  VocabularyDictionaryWithCount,
} from "./repositories/vocabulary-dictionary.repository.js";
export { vocabularyDictionaryRepository } from "./repositories/vocabulary-dictionary.repository.js";
export { webLoginRepository } from "./repositories/web-login.repository.js";
export { wordContextRepository } from "./repositories/word-context.repository.js";
export { wordOfDayRepository } from "./repositories/word-of-day.repository.js";
export { wordPackRepository } from "./repositories/word-pack.repository.js";
export type { WordPickerPreset, WordPickerPresetInput } from "./repositories/word-picker-preset.repository.js";
export { wordPickerPresetRepository } from "./repositories/word-picker-preset.repository.js";
export type {
  CreateWordPickerRunInput,
  WordPickerItem,
  WordPickerItemInput,
  WordPickerRun,
} from "./repositories/word-picker-run.repository.js";
export { wordPickerRunRepository } from "./repositories/word-picker-run.repository.js";
export { wordReviewRepository } from "./repositories/word-review.repository.js";
export type { RetentionResult } from "./retention.js";
export { DEFAULT_RETENTION_DAYS, PRODUCT_EVENT_RETENTION_DAYS, runTelemetryRetention } from "./retention.js";
export type {
  IssueStatus,
  IssueType,
  NotificationHistory,
  ReleaseAnnouncementDelivery,
  ReportedIssue,
} from "./schema.js";
export * from "./schema.js";
export { notificationHistory } from "./schema.js";
export { settingsAdapter } from "./settings-adapter.js";
export type { UserMode } from "./user-modes.js";
export { USER_MODES } from "./user-modes.js";
export { createWordLanguageSweep } from "./word-language-sweep.js";
export { schema };
