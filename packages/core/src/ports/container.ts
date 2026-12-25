/**
 * Service Container — aggregates all port interfaces into a single DI container.
 */
import type { ContextLookupFn } from "../modules/context-enrichment/types.js";
import type { FindWordLanguagesFn } from "../modules/language-detect/types.js";
import type { MomentumService } from "../modules/momentum/momentum.service.js";
import type { ProgressService } from "../modules/momentum/progress.service.js";
import type { AIPort } from "./ai.port.js";
import type { CardTemplateRepository } from "./card-template.repository.js";
import type { ConversationRepository } from "./conversation.repository.js";
import type { FeatureAccessPort } from "./feature-access.port.js";
import type { IdentityRepository } from "./identity.repository.js";
import type { LanguageCachePort } from "./language-cache.port.js";
import type { LanguageDetectionRepository } from "./language-detection.repository.js";
import type { LearningMistakeRepository } from "./learning-mistake.repository.js";
import type { LearningPathRepository } from "./learning-path.repository.js";
import type { MentorMessageRepository } from "./mentor-message.repository.js";
import type { NotificationRepository } from "./notification.repository.js";
import type { NotificationTemplateRepository } from "./notification-template.repository.js";
import type { OnboardingDemoCardRepository } from "./onboarding-demo-card.repository.js";
import type { PaymentPort } from "./payment.port.js";
import type { PlacementRepository } from "./placement.repository.js";
import type { ProductEventRepository } from "./product-event.repository.js";
import type { ProgressRepository } from "./progress.repository.js";
import type { PromoRepository } from "./promo.repository.js";
import type { QuickTranslationRepository } from "./quick-translation.repository.js";
import type { ReportedIssueRepository } from "./reported-issue.repository.js";
import type { RequestTimingRepository } from "./request-timing.repository.js";
import type { RewardRepository } from "./reward.repository.js";
import type { SettingsPort } from "./settings.port.js";
import type { SharedDictionaryRepository } from "./shared-dictionary.repository.js";
import type { StudyContentRepository } from "./study-content.repository.js";
import type { StudyDayRepository } from "./study-day.repository.js";
import type { StudyProgressRepository } from "./study-progress.repository.js";
import type { SubscriptionRepository } from "./subscription.repository.js";
import type { TranslationRequestRepository } from "./translation-request.repository.js";
import type { TranslationTemplateRepository } from "./translation-template.repository.js";
import type { TtsCacheRepository } from "./tts-cache.repository.js";
import type { UserRepository } from "./user.repository.js";
import type { VideoVocabularyRepository } from "./video-vocabulary.repository.js";
import type { VocabularyRepository } from "./vocabulary.repository.js";
import type { VocabularyDictionaryRepository } from "./vocabulary-dictionary.repository.js";
import type { WebLoginRepository } from "./web-login.repository.js";
import type { WordPackRepository } from "./word-pack.repository.js";
import type { WordPickerPresetRepository, WordPickerRunRepository } from "./word-picker.repository.js";
import type { WordReviewRepository } from "./word-review.repository.js";

/**
 * Service Container — aggregates all port interfaces.
 * This is the composition root interface.
 */
export interface ServiceContainer {
  userRepository: UserRepository;
  /** Channel identity resolution (userId ↔ channel externalId), Fable T24/A1. */
  identityRepository: IdentityRepository;
  /** Sign-ins to the site confirmed in the bot. */
  webLoginRepository: WebLoginRepository;
  vocabularyRepository: VocabularyRepository;
  vocabularyDictionaryRepository: VocabularyDictionaryRepository;
  /** Dictionaries learners keep together with friends. */
  sharedDictionaryRepository: SharedDictionaryRepository;
  /** What learners earned for adding words to shared dictionaries day after day. */
  rewardRepository: RewardRepository;
  /** Short translations kept for everyone: the extension's, and those of words that friends share. */
  quickTranslationRepository: QuickTranslationRepository;
  translationTemplateRepository: TranslationTemplateRepository;
  /** What a review card's front shows — synonyms, example, recall hint. */
  cardTemplateRepository: CardTemplateRepository;
  /** What an opened word notification shows below the recall question. */
  notificationTemplateRepository: NotificationTemplateRepository;
  wordReviewRepository: WordReviewRepository;
  notificationRepository: NotificationRepository;
  /** Durable mentor-chat threads — reply-continuation lookups and history (mentor MVP). */
  mentorMessageRepository: MentorMessageRepository;
  /** Live voice conversations and their turns (Task 90). */
  conversationRepository: ConversationRepository;
  /** Mistakes from every section, scheduled for review until fixed (Task 90). */
  learningMistakeRepository: LearningMistakeRepository;
  /** The level a learner really has, from the level test (Task 100). */
  placementRepository: PlacementRepository;
  learningPathRepository: LearningPathRepository;
  studyContentRepository: StudyContentRepository;
  studyProgressRepository: StudyProgressRepository;
  studyDayRepository: StudyDayRepository;
  progressRepository: ProgressRepository;
  /** Effort journal and momentum snapshot — the only writer of `momentum_events` (Task 81). */
  momentumService: MomentumService;
  /** Goal ladder on `/progress`: month ledger and the every-N-months reward. */
  progressService: ProgressService;
  translationRequestRepository: TranslationRequestRepository;
  languageDetectionRepository: LanguageDetectionRepository;
  /** Product-analytics journal — purchase funnel, feature usage, mode switches. */
  productEventRepository: ProductEventRepository;
  requestTimingRepository: RequestTimingRepository;
  reportedIssueRepository: ReportedIssueRepository;
  /** Pre-rendered onboarding hook cards (Task 72). */
  onboardingDemoCardRepository: OnboardingDemoCardRepository;
  languageCache: LanguageCachePort;
  ai: AIPort;
  settings: SettingsPort;
  /** Pronunciation cache — Telegram file_ids for already-synthesized words (Task 77). */
  ttsCacheRepository: TtsCacheRepository;
  /** Dictionary context lookup used by the translate enrichment layer. */
  contextLookup: ContextLookupFn;
  /** Single-word language sweep used by single-word detection. */
  wordLanguageSweep: FindWordLanguagesFn;
  featureAccess?: FeatureAccessPort;
  /** Promo codes and the features they (or an admin) opened for one person. */
  promoRepository: PromoRepository;
  /** Always populated by the composition root (`container.ts`) — not gated behind a feature flag. */
  videoVocabularyRepository: VideoVocabularyRepository;
  /** Curated word-picker angles authored in the admin panel. */
  wordPickerPresetRepository: WordPickerPresetRepository;
  /** Generated word-picker sets and the items in them. */
  wordPickerRunRepository: WordPickerRunRepository;
  /** Curated words a lapsed learner is won back with (Task 87). */
  wordPackRepository: WordPackRepository;
  paymentPort?: PaymentPort;
  subscriptionRepository?: SubscriptionRepository;
}
