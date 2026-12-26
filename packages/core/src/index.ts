// Logger — singleton pino, also exported from here for convenience

export type {
  AIFailover,
  AIImage,
  AIModel,
  AIPort,
  AIRequestLog,
  ChatMessage,
  ChatOptions,
  GenerateObjectFn,
  GenerateOptions,
  SpeechOptions,
  SpeechResult,
  TranscribeOptions,
  TranscriptionResult,
} from "./ports/ai.port.js";
export type {
  ArticlePhrase,
  ArticleProcess,
  ArticleProcessStatus,
  ArticleVocabularyRepository,
  CreateArticleProcessInput,
  SaveArticlePhraseInput,
} from "./ports/article-vocabulary.repository.js";
export { BOT_SIGNALS, type BotSignal, type BotSignalPort, botSignalPath } from "./ports/bot-signal.port.js";
export type { CardTemplateRepository } from "./ports/card-template.repository.js";
export type { ClimbCompanionRepository, ClimbConsent } from "./ports/climb-companion.repository.js";
export type { ServiceContainer } from "./ports/container.js";
export type {
  ConversationKind,
  ConversationListItem,
  ConversationPhrase,
  ConversationRepository,
  ConversationReview,
  ConversationRole,
  ConversationSession,
  ConversationStatus,
  ConversationTurn,
  LessonSource,
} from "./ports/conversation.repository.js";
// Ports — service container for dependency injection
export type { EncyclopediaPort } from "./ports/encyclopedia.port.js";
export type { ExtensionConnection, ExtensionConnectionRepository } from "./ports/extension-connection.repository.js";
export type { FeatureAccessPort, FeatureAccessResult, FeatureAccessSubject } from "./ports/feature-access.port.js";
export { defaultFeatureAccess } from "./ports/feature-access.port.js";
export type {
  FriendRecord,
  FriendRepository,
  Friendship,
  FriendshipStatus,
  Inviter,
} from "./ports/friend.repository.js";
export type { FriendNewsPort } from "./ports/friend-news.port.js";
export type { IdentityRepository } from "./ports/identity.repository.js";
export type { CachedLanguage, LanguageCachePort } from "./ports/language-cache.port.js";
export type {
  LanguageDetectionRepository,
  RecordLanguageDetectionEventInput,
} from "./ports/language-detection.repository.js";
export type { LearnerProfile, LearnerProfileRepository } from "./ports/learner-profile.repository.js";
export type {
  LearningMistake,
  LearningMistakeRepository,
  MistakeCategoryCount,
  MistakeSource,
  MistakeSrsState,
  NewLearningMistake,
} from "./ports/learning-mistake.repository.js";
export type {
  LearningPathRepository,
  LearningPathState,
  PathAdvice,
  PathMonth,
  SummarySpan,
} from "./ports/learning-path.repository.js";
export type { LoginVerifier, VerifiedLogin } from "./ports/login-verifier.port.js";
export type { LookupSectionsRepository, StoredLookupSection } from "./ports/lookup-sections.repository.js";
export type { MailMessage, MailPort } from "./ports/mail.port.js";
export type {
  MentorHistoryMessage,
  MentorMessageRepository,
  MentorTurnRecord,
} from "./ports/mentor-message.repository.js";
export type {
  MomentumReplayEvent,
  MomentumRepository,
  RecordMomentumEventInput,
} from "./ports/momentum.repository.js";
export type {
  NotificationType,
  NotificationUser,
} from "./ports/notification.repository.js";
export type { NotificationTemplateRepository } from "./ports/notification-template.repository.js";
export type { PasskeyAnswer, PasskeyVerifier } from "./ports/passkey.port.js";
export type { PasskeyRepository } from "./ports/passkey.repository.js";
export type { PathDeed, PathDeedKept, PathJournalRepository } from "./ports/path-journal.repository.js";
export type {
  ChargeState,
  ChargeStatus,
  CheckoutResult,
  HostedChargeRequest,
  HostedCheckout,
  HostedCheckoutRequest,
  HostedPaymentProvider,
  Money,
  PaymentPort,
  RenewableSubscription,
  RenewalResult,
} from "./ports/payment.port.js";
export type { CreatePaymentInput, Payment, PaymentRepository } from "./ports/payment.repository.js";
export type { NewPlacementResult, PlacementRepository, PlacementResult } from "./ports/placement.repository.js";
export type {
  ProductEvent,
  ProductEventRepository,
  RecordProductEventInput,
} from "./ports/product-event.repository.js";
export { PRODUCT_EVENTS } from "./ports/product-event.repository.js";
export type { ProgressRepository } from "./ports/progress.repository.js";
export type {
  FeatureGrant,
  GiftPlan,
  GrantLimits,
  PromoActivation,
  PromoCode,
  PromoRefusal,
  PromoRepository,
} from "./ports/promo.repository.js";
export { GIFT_PLANS } from "./ports/promo.repository.js";
export type {
  NotificationChannel,
  PushSubscriptionKeys,
  PushSubscriptionRepository,
  StoredPushSubscription,
  WebPushResult,
  WebPushSender,
} from "./ports/push-subscription.repository.js";
export type {
  EncyclopediaArticle,
  QuickDetail,
  QuickDetailKey,
  QuickDetailRepository,
} from "./ports/quick-detail.repository.js";
export type { QuickTranslationEntry, QuickTranslationRepository } from "./ports/quick-translation.repository.js";
export type {
  IssueReportExtras,
  IssueScreenshot,
  IssueType,
  ReportedIssue,
  ReportedIssueRepository,
} from "./ports/reported-issue.repository.js";
export type {
  RecordRequestTimingInput,
  RequestTimingRepository,
} from "./ports/request-timing.repository.js";
export type { EarnedReward, RewardRepository } from "./ports/reward.repository.js";
export type {
  AIGenerationDefaults,
  ConversationConfig,
  DictionaryConfig,
  MemeTalkConfig,
  MentorConfig,
  NotificationDefaults,
  PhotoTranslateConfig,
  PhotoWordsConfig,
  PlanLimitConfig,
  QuickLookupConfig,
  SettingsPort,
  SttConfig,
  TtsConfig,
  VideoVocabularyConfig,
  WordExplainConfig,
} from "./ports/settings.port.js";
export type {
  DictionaryInvitation,
  PublishOutcome,
  SharedDictionaryPerson,
  SharedDictionaryRepository,
  SharedDictionaryWord,
  WordAddition,
} from "./ports/shared-dictionary.repository.js";
export type {
  SharedWord,
  SharedWordRepository,
  WordMeaning,
  WordPair,
  WordToShare,
} from "./ports/shared-word.repository.js";
export type {
  NewStudyMark,
  StudyContentRepository,
  StudyMark,
  StudyMarkKind,
  StudyTopicRow,
} from "./ports/study-content.repository.js";
export type { StudyDayRepository } from "./ports/study-day.repository.js";
export type {
  GrammarTopicState,
  StudyProgress,
  StudyProgressRepository,
} from "./ports/study-progress.repository.js";
export type {
  CreateSubscriptionInput,
  Subscription,
  SubscriptionRepository,
  SubscriptionStatus,
} from "./ports/subscription.repository.js";
export type {
  OwnedTestAccount,
  TestAccount,
  TestAccountLink,
  TestAccountOwner,
  TestAccountRepository,
  TestAccountStart,
} from "./ports/test-account.repository.js";
export type {
  TranslationRequest,
  TranslationRequestRepository,
} from "./ports/translation-request.repository.js";
export type {
  TtsCacheHit,
  TtsCacheKey,
  TtsCacheRepository,
} from "./ports/tts-cache.repository.js";
export type {
  ActivationNudgeCandidate,
  AudienceGroup,
  NewUser,
  SubscriptionPlan,
  User,
  UserLanguageSettings,
  UserLearningLanguage,
} from "./ports/user.repository.js";
export { ACTIVATION_NUDGE_SOURCE } from "./ports/user.repository.js";
export type { ChannelLinkPort, ChannelVideo, VideoChannel, VideoChannelPort } from "./ports/video-channel.port.js";
export type {
  ChannelRecommendation,
  VideoFeedbackRepository,
} from "./ports/video-feedback.repository.js";
export type { FoundVideo, VideoSearchPort } from "./ports/video-search.port.js";
export type {
  VideoPhrase,
  VideoProcess,
  VideoVocabularyRepository,
} from "./ports/video-vocabulary.repository.js";
export type {
  CreateVocabularyInput,
  DayWordCounts,
  DictionaryFilters,
  DictionaryListOptions,
  DictionaryListSort,
  EntrySrsLevel,
  EntrySrsRow,
  SrsDueVocabularyCard,
  StudiedWords,
  UpdateSrsStateInput,
  UpdateTranslationData,
  VocabDifficulty,
  VocabTranslationDetails,
  VocabularyEntry,
  VocabularyEntryWithTranslations,
  VocabularyRepository,
  VocabularySource,
  VocabularyTranslation,
} from "./ports/vocabulary.repository.js";
export type {
  VocabularyDictionary,
  VocabularyDictionaryRepository,
  VocabularyDictionaryWithCount,
} from "./ports/vocabulary-dictionary.repository.js";
export type { WebLoginRepository } from "./ports/web-login.repository.js";
export type {
  ActiveWordPackItem,
  PublishWordPackInput,
  WordPack,
  WordPackRepository,
} from "./ports/word-pack.repository.js";
export type {
  CreateWordPickerRunInput,
  WordPickerItem,
  WordPickerItemInput,
  WordPickerPreset,
  WordPickerPresetRepository,
  WordPickerRun,
  WordPickerRunRepository,
} from "./ports/word-picker.repository.js";

// Logger

export { logger } from "./logger.js";
export type { Logger } from "./logger-interface.js";
export { getLogger, setLogger } from "./logger-interface.js";

// Observability — ambient trace context and the structured event stream

export type { EventFields, EventLevel } from "./observability/events.js";
export { errorFields, logEvent, tracedOperation } from "./observability/events.js";
export type { TraceContext } from "./observability/trace-context.js";
export {
  enrichTrace,
  getTraceContext,
  newTraceId,
  runWithTrace,
  traceChannel,
} from "./observability/trace-context.js";

// Modules

export {
  type ArticleFlowDeps,
  articleExtractionResultSchema,
  computeArticlePhraseTarget,
  processArticle,
  saveAllArticlePhrases,
  saveArticlePhrase,
} from "./modules/article-vocabulary/index.js";
export * from "./modules/climb-together/service.js";
export * from "./modules/context-enrichment/index.js";
export {
  answerLastTurn,
  type ConversationContext,
  type ConversationDeps,
  type ConversationEvent,
  type Emit as ConversationEmit,
  finishConversation,
  type LearnerAudio,
  offerHelp,
  openConversation,
  type TurnMistake,
  takeLearnerTurn,
  VERBATIM_TRANSCRIPTION_PROMPT,
} from "./modules/conversation/conversation.service.js";
export { DEFAULT_CONVERSATION_CONFIG } from "./modules/conversation/conversation-config.js";
export {
  type ConversationSetup,
  isStaleSession,
  resolveConversationSetup,
} from "./modules/conversation/conversation-setup.js";
export {
  checkConversationMinutes,
  type MinutesDecision,
  monthStartUtc,
  shouldWrapUp,
  WRAP_UP_SEC,
} from "./modules/conversation/minutes.js";
export {
  answerMistake,
  mistakeCategoryLabel,
  RESOLVE_STREAK,
  recordMistakeAnswer,
} from "./modules/conversation/mistake-review.js";
export { ORAL_ISSUE_CATEGORIES } from "./modules/conversation/oral-check.js";
export { topMistakes } from "./modules/conversation/review.js";
export { CONVERSATION_SCENES, type ConversationScene } from "./modules/conversation/scenes.js";
export {
  estimateSpeechSec,
  splitSentences,
  stripStressMarks,
  wavDurationSec,
} from "./modules/conversation/speech-text.js";
export { CONVERSATION_TONES, conversationTone, MAX_CUSTOM_TONE_CHARS } from "./modules/conversation/tones.js";
export {
  applyRepairs,
  buildTranscriptRepairPrompt,
  transcriptRepairSchema,
} from "./modules/conversation/transcript-repair.js";
export {
  buildTurnEndPrompt,
  plainlyUnfinished,
  TURN_END_REASONS,
  type TurnEndPromptInput,
  type TurnEndReason,
  type TurnEndVerdict,
  turnEndSchema,
} from "./modules/conversation/turn-end.js";
export { tutorVoice, VOICE_SAMPLE_TEXT } from "./modules/conversation/tutor-voice.js";
export { keepWrittenMistakes } from "./modules/conversation/written-mistakes.js";
export * from "./modules/entitlements/index.js";
export * from "./modules/exercises/index.js";
export * from "./modules/expressions/index.js";
export * from "./modules/friends/friend-card.js";
export { withFriendNews } from "./modules/friends/friend-news.js";
export * from "./modules/friends/service.js";
export {
  lockSpeech,
  type PhraseGame,
  phraseAround,
  savedGamePhrases,
  saveGamePhrase,
} from "./modules/game-phrases/game-phrases.js";
export * from "./modules/grammar-check/index.js";
export * from "./modules/grammar-track/index.js";
export { defaultDictionaryName } from "./modules/i18n/default-dictionary-name.js";
export * from "./modules/i18n/index.js";
export * from "./modules/identity/accounts.js";
export { createPasskeys, PASSKEY_CHANNEL } from "./modules/identity/passkeys.js";
export {
  canUseTestAccounts,
  createTestAccounts,
  makeTestAccountLink,
  removeOldTestAccounts,
  testAccountUrl,
} from "./modules/identity/test-accounts.js";
export { createWebLogin } from "./modules/identity/web-login.js";
export * from "./modules/idiom-analysis/index.js";
export * from "./modules/input-analysis/index.js";
export * from "./modules/issue-reports/index.js";
export * from "./modules/language-detect/index.js";
export { nicknamePresets } from "./modules/learner-profile/nickname-presets.js";
export * from "./modules/learner-profile/rules.js";
export {
  ensureLearnerProfile,
  type SaveProfileOutcome,
  saveLearnerProfile,
} from "./modules/learner-profile/service.js";
export * from "./modules/learning-path/index.js";
export * from "./modules/learning-topics/index.js";
export { finishLesson, type LessonChunk, type LessonLine, takeLessonChunk } from "./modules/lesson/lesson.service.js";
export {
  acceptsLessonChunks,
  channelFits,
  checkLessonAllowance,
  LESSON_CHANNELS,
  LESSON_MAX_MIN,
  LESSON_SOURCES,
  type LessonAllowance,
  type LessonChannel,
  lessonOrder,
} from "./modules/lesson/lesson-rules.js";
export { type LimitUse, type LimitUseDeps, readLimitUse } from "./modules/limit-use/limit-use.js";
export * from "./modules/meme-talk/index.js";
export {
  type CardMentorContext,
  composeCardMentorTurn,
  type MentorCard,
  renderCardForMentor,
} from "./modules/mentor/card-context.js";
export {
  MENTOR_MAX_INPUT_LENGTH,
  type MentorModels,
  type MentorSetup,
  resolveMentorModels,
  resolveMentorSetup,
} from "./modules/mentor/mentor-setup.js";
export type { MentorPromptOptions } from "./modules/mentor/prompt.builder.js";
export { buildMentorSystemPrompt, MAX_MENTOR_HISTORY } from "./modules/mentor/prompt.builder.js";
export {
  activeDaysFromEvents,
  applyEffort,
  cappedWeight,
  decay,
  localDayBounds,
  localDayKey,
  localDayOf,
  resolveBand,
} from "./modules/momentum/momentum.math.js";
export { creditEffort, recordMatureIfCrossed, withReviewRecording } from "./modules/momentum/momentum.recording.js";
export type {
  MomentumService,
  MomentumServiceDeps,
  MomentumView,
  RecordEffortInput,
  RecordEffortResult,
  RecoveryDecision,
} from "./modules/momentum/momentum.service.js";
export { createMomentumService, RECOVERY_GAP_MS } from "./modules/momentum/momentum.service.js";
export type {
  EffortKind,
  MomentumBand,
  MomentumEventKind,
  MomentumSnapshot,
  MomentumState,
  MotivationConfig,
  PraiseDecision,
  PraiseKind,
} from "./modules/momentum/momentum.types.js";
export {
  BAND_THRESHOLDS,
  DAILY_CAPS,
  DEFAULT_MOTIVATION_CONFIG,
  EFFORT_KINDS,
  EFFORT_WEIGHTS,
  HALF_LIFE_MS,
  MOMENTUM_CLAIM_KINDS,
  parseMotivationConfig,
} from "./modules/momentum/momentum.types.js";
export type {
  PraiseEvidence,
  PraiseOutcome,
  PraiseSuppressionReason,
  SelectPraiseInput,
} from "./modules/momentum/praise.selector.js";
export { PRAISE_COOLDOWN_MS, PRAISE_WEEKLY_CAP, selectPraise } from "./modules/momentum/praise.selector.js";
export type { ProgressService, ProgressView } from "./modules/momentum/progress.service.js";
export { createProgressService } from "./modules/momentum/progress.service.js";
export type { ProgressLadderCopy } from "./modules/momentum/progress-copy.js";
export { renderProgressLadder } from "./modules/momentum/progress-copy.js";
export type {
  ActivityEvent,
  ProgressGoalsConfig,
  ProgressGoalType,
} from "./modules/momentum/progress-goals.js";
export {
  DEFAULT_PROGRESS_GOALS,
  dayTaskState,
  nearestGoal,
  nextMilestone,
  PROGRESS_MILESTONES,
  progressGoalsConfig,
  rhythmWeek,
  safeTimezone,
} from "./modules/momentum/progress-goals.js";
export * from "./modules/notifications/index.js";
export { firstStepsFor, installOfferDue, SETUP_DONE_STEP, SETUP_LEFT_STEP } from "./modules/onboarding/first-steps.js";
export { dealFirstWords, type FirstWords } from "./modules/onboarding/first-words.js";
export type { HookWord, HookWordCategory } from "./modules/onboarding/hook-words.js";
export { getHookWordLanguages, getHookWords, HOOK_WORDS } from "./modules/onboarding/hook-words.js";
export type { ResolvedVideoSuggestion, VideoSuggestion } from "./modules/onboarding/video-suggestions.js";
export {
  getVideoSuggestionLanguages,
  getVideoSuggestions,
  getVideoSuggestionsForLangs,
  MAX_VIDEO_SUGGESTIONS,
  resolveVideoSuggestion,
} from "./modules/onboarding/video-suggestions.js";
export * from "./modules/photo-translate/index.js";
export * from "./modules/photo-words/index.js";
export * from "./modules/placement/index.js";
export * from "./modules/practice/index.js";
export * from "./modules/product-features/index.js";
export * from "./modules/promo/promo.js";
export * from "./modules/promo/promo.service.js";
export * from "./modules/quick-lookup/index.js";
export * from "./modules/rate-limit/index.js";
export * from "./modules/release-notes/index.js";
export { AI_GENERATION_DEFAULTS, parseAIGenerationDefaults } from "./modules/settings/ai-defaults.schema.js";
export { MAX_LEARNING_LANGS } from "./modules/settings/learning-langs.js";
export * from "./modules/settings/settings.service.js";
export type {
  LanguageSettingsPatch,
  LanguageSettingsValidation,
} from "./modules/settings/validate-language-settings.js";
export { validateLanguageSettings } from "./modules/settings/validate-language-settings.js";
export * from "./modules/shared-dictionaries/people.js";
export * from "./modules/shared-dictionaries/reward-list.js";
export * from "./modules/shared-dictionaries/rewards.js";
export * from "./modules/shared-dictionaries/study-rewards.js";
export * from "./modules/shared-dictionaries/words.js";
export { wordOfEntry } from "./modules/shared-words/for-learner.js";
export * from "./modules/shared-words/link.js";
export { climbToken, inviteOf, isClimbToken, isWordToken, newWordToken } from "./modules/shared-words/link-token.js";
export * from "./modules/shared-words/service.js";
export * from "./modules/shared-words/telling.js";
export * from "./modules/srs/index.js";
export { saveStarterWord } from "./modules/starter-words/save-starter-word.js";
export { findStarterWord, type StarterWord, starterWords } from "./modules/starter-words/starter-words.js";
export * from "./modules/subscriptions/checkout.js";
export * from "./modules/subscriptions/index.js";
export * from "./modules/subscriptions/plan-price.js";
export * from "./modules/subscriptions/purchase.js";
export * from "./modules/subscriptions/start-on-plan.js";
export * from "./modules/subscriptions/trial.js";
export { type WelcomeOffer, welcomeOffer } from "./modules/subscriptions/welcome-offer.js";
export * from "./modules/topics/index.js";
export * from "./modules/translate-flow/index.js";
export * from "./modules/translation/index.js";
export type { SpeakableCard } from "./modules/tts/pronounceable-langs.js";
export { resolvePronounceableText, selectPronounceableLangs } from "./modules/tts/pronounceable-langs.js";
export type {
  PronunciationDeps,
  PronunciationFailure,
  PronunciationInput,
  PronunciationResult,
  SynthesizedSpeech,
} from "./modules/tts/pronunciation.service.js";
export { hashTtsText, normalizeTtsText, playPronunciation } from "./modules/tts/pronunciation.service.js";
export { readSpeechFormat, type SpeechFormat, speechModelUrl } from "./modules/tts/speech-format.js";
export type {
  ExampleInput,
  ValidateInput,
  ValidationError,
  ValidationResult,
} from "./modules/validation/index.js";
// Validation — ExpressionType is also exported from translation, so we
// re-export everything except the duplicate to avoid TS2308.
export {
  validate,
  validateExamples,
  validateSchema,
  validateSemantic,
} from "./modules/validation/index.js";
export { createCreatorAbouts } from "./modules/video-vocabulary/creator-abouts.js";
export { createFreshVideos, dayOf } from "./modules/video-vocabulary/fresh-videos.js";
export type { ExtractedPhrase, ExtractionResult } from "./modules/video-vocabulary/index.js";
export {
  buildExtractionPrompt,
  computePhraseTarget,
  extractedPhraseSchema,
  extractionResultSchema,
  extractPhrasesFromTranscript,
} from "./modules/video-vocabulary/index.js";
export { recommendChannel } from "./modules/video-vocabulary/recommend-channel.js";
export { byLikes, recommendedChannels } from "./modules/video-vocabulary/recommended.js";
export { translateVideoTitle } from "./modules/video-vocabulary/title-translation.js";
export {
  CREATORS_SHOWN,
  fillCreatorProfiles,
  findCreatorVideos,
  findVideos,
  getVideoCreatorGroups,
} from "./modules/video-vocabulary/video-creators.js";
export {
  checkVideoAllowance,
  processVideo,
  type SaveVideoPhraseOptions,
  saveAllVideoPhrases,
  saveVideoPhrase,
  type TranscriptSource,
  type VideoAllowance,
  type VideoFlowDeps,
  type VideoProcessOutcome,
} from "./modules/video-vocabulary/video-flow.js";
export {
  acceptDictionaryName,
  MAX_DICTIONARY_NAME_LENGTH,
} from "./modules/vocabulary/dictionary-name.js";
export {
  type EnrichEntryInput,
  type EnrichSavedEntryDeps,
  enrichSavedEntry,
} from "./modules/vocabulary/enrich-saved-entry.js";
export type { LanguageOrderContext } from "./modules/vocabulary/translation-order.js";
export {
  createLanguageOrderContext,
  languageOrderFromSettings,
  languageRank,
  orderLangCodes,
  orderRecordEntries,
  orderTranslations,
} from "./modules/vocabulary/translation-order.js";
export { type LangResolver, toTranslateOutput, toVocabularyInput } from "./modules/vocabulary/vocabulary-mapper.js";
export * from "./modules/word-explain/index.js";
export * from "./modules/word-feed/index.js";
export { dailyWordRows } from "./modules/word-of-day/daily-words.js";
export { findWordOfDay, saveWordOfDay, type WordOfDay, wordOfDay } from "./modules/word-of-day/word-of-day.js";
export { localizePackWords, WORD_PACK_MIN_LEVEL } from "./modules/word-packs/localize.service.js";
export type { LocalizedPackWord, PackLocalizationResult, PackSourceWord } from "./modules/word-packs/types.js";
export type {
  CefrLevel,
  DefaultWordPickerPreset,
  PickedItem,
  PickedItemType,
  PickResult,
  SavePickedItemOptions,
  WordPickAngle,
  WordPickDeps,
  WordPickOutcome,
  WordPickRequest,
  WordPickSetRequest,
} from "./modules/word-picker/index.js";
export {
  buildWordPickPrompt,
  DEFAULT_WORD_PICKER_PRESETS,
  eligiblePresetLangs,
  generateWordPickSet,
  normalizeWord,
  pickResultSchema,
  pickWords,
  presetAngle,
  presetTitle,
  rotateTopics,
  savePickedItem,
  sceneAngle,
  topicAngle,
} from "./modules/word-picker/index.js";
export * from "./modules/word-snake/index.js";
export type * from "./ports/lookup-history.repository.js";
export type * from "./ports/onboarding-demo-word.repository.js";
export type {
  DailyWord,
  DailyWordRow,
  DailyWordText,
  ShownDailyWord,
  WordOfDayRepository,
} from "./ports/word-of-day.repository.js";
export type {
  AnswerDetails,
  AnsweredWord,
  PlayedGameWord,
  WordReviewRepository,
} from "./ports/word-review.repository.js";
export {
  type AICircuitEvent,
  type AICircuitObserver,
  BreakerRegistry,
  getBreaker,
  resetBreakerRegistry,
  setAICircuitObserver,
} from "./resilience/breaker-registry.js";
export type { CircuitBreakerConfig, CircuitState } from "./resilience/circuit-breaker.js";
// Resilience — per-model circuit breaker (Phase 3)
export { CircuitBreaker } from "./resilience/circuit-breaker.js";
export {
  AIModelNotConfiguredError,
  buildAiFailover,
  MIN_FAILOVER_BUDGET_MS,
  RESERVED_FALLBACK_MS,
  resolveDefaultAIModel,
  resolveFallbackAIModel,
} from "./shared/ai-model.js";
export { PRODUCTION_BOT_USERNAME } from "./shared/bot-username.js";
// Shared
export type { CardFrontFields } from "./shared/card-template.types.js";
export {
  CARD_FRONT_FIELD_KEYS,
  DEFAULT_CARD_FRONT_FIELDS,
  isCardFrontField,
} from "./shared/card-template.types.js";
export { CEFR_LEVELS, DEFAULT_GOAL_LEVEL, goalLevelOf, isCefrLevel } from "./shared/cefr.js";
export * from "./shared/errors.js";
export { formatLongDate } from "./shared/format-date.js";
export type { NotificationTemplateFields } from "./shared/notification-template.types.js";
export {
  DEFAULT_NOTIFICATION_TEMPLATE_FIELDS,
  isNotificationTemplateField,
  NOTIFICATION_TEMPLATE_FIELD_KEYS,
} from "./shared/notification-template.types.js";
export { isFinitePositive } from "./shared/numbers.js";
export { applyTemplateFields, templatePreviewOutput } from "./shared/template-preview.js";
export type { InputContext } from "./shared/translation-template.service.js";
export {
  resolveOutputConfig,
  resolveTemplate,
} from "./shared/translation-template.service.js";
export type {
  TemplateFields,
  UserTranslationTemplate,
} from "./shared/translation-template.types.js";
export {
  DEFAULT_TEMPLATE,
  TEMPLATE_FIELD_KEYS,
  templateToOutputConfig,
} from "./shared/translation-template.types.js";
