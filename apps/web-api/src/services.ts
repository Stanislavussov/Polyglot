import type {
  ArticleVocabularyRepository,
  BotSignalPort,
  ExtensionConnectionRepository,
  HostedCheckoutService,
  LoginVerifier,
  PushSubscriptionRepository,
  QuickTranslationRepository,
  ServiceContainer,
} from "@polyglot/core";

/**
 * The slice of the bot's service container the web app uses. Typed as a Pick so
 * an integration test can hand in the bot harness's container and both channels
 * run against the same repositories, settings and AI mock.
 */
export type WebServices = Pick<
  ServiceContainer,
  | "userRepository"
  | "identityRepository"
  | "vocabularyRepository"
  | "vocabularyDictionaryRepository"
  | "wordReviewRepository"
  | "translationRequestRepository"
  | "languageDetectionRepository"
  | "translationTemplateRepository"
  | "subscriptionRepository"
  | "settings"
  | "languageCache"
  | "contextLookup"
  | "wordLanguageSweep"
  | "ai"
  | "featureAccess"
  | "cardTemplateRepository"
  | "notificationRepository"
  | "reportedIssueRepository"
  | "videoVocabularyRepository"
  | "wordPickerPresetRepository"
  | "wordPickerRunRepository"
  | "momentumService"
  | "progressService"
  | "conversationRepository"
  | "learningMistakeRepository"
> & {
  /** Web-only: the bot reads subscriptions straight from adapter-db when it delivers. */
  pushSubscriptionRepository: PushSubscriptionRepository;
  /** Web-only: browsers whose extension may translate and save for a learner. */
  extensionConnectionRepository: ExtensionConnectionRepository;
  /** Web-only: the extension's short translations, shared between learners. */
  quickTranslationRepository: QuickTranslationRepository;
  /** Web-only until the bot gets articles. */
  articleVocabularyRepository: ArticleVocabularyRepository;
  /** Web-only card checkout; absent while the shop has no provider credentials — the page then links to the bot. */
  hostedCheckout?: HostedCheckoutService;
  /** Web-only "Sign in with Google"; absent without GOOGLE_CLIENT_ID. */
  googleLogin?: LoginVerifier;
  /** Wakes the bot for work it would otherwise have to poll for; absent where no bot runs alongside. */
  botSignals?: BotSignalPort;
};
