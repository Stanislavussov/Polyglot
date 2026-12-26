import type {
  ArticleVocabularyRepository,
  BotSignalPort,
  ClimbCompanionRepository,
  EncyclopediaPort,
  ExtensionConnectionRepository,
  FriendRepository,
  HostedCheckoutService,
  LearnerProfileRepository,
  LoginVerifier,
  LookupHistoryRepository,
  LookupSectionsRepository,
  OnboardingDemoWordRepository,
  PasskeyRepository,
  PathJournalRepository,
  PushSubscriptionRepository,
  QuickDetailRepository,
  QuickTranslationRepository,
  ServiceContainer,
  SharedWordRepository,
  TestAccountRepository,
  VideoFeedbackRepository,
  WordOfDayRepository,
} from "@polyglot/core";
import type { FriendNews } from "./friend-news.js";

/**
 * The slice of the bot's service container the web app uses. Typed as a Pick so
 * an integration test can hand in the bot harness's container and both channels
 * run against the same repositories, settings and AI mock.
 */
export type WebServices = Pick<
  ServiceContainer,
  | "userRepository"
  | "identityRepository"
  | "webLoginRepository"
  | "vocabularyRepository"
  | "vocabularyDictionaryRepository"
  | "sharedDictionaryRepository"
  | "rewardRepository"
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
  | "promoRepository"
  | "productEventRepository"
  | "cardTemplateRepository"
  | "notificationRepository"
  | "reportedIssueRepository"
  | "videoVocabularyRepository"
  | "wordPickerPresetRepository"
  | "wordPickerRunRepository"
  | "momentumService"
  | "conversationRepository"
  | "learningMistakeRepository"
  | "placementRepository"
  | "learningPathRepository"
  | "studyContentRepository"
  | "studyProgressRepository"
  | "studyDayRepository"
  | "progressRepository"
> & {
  /** Web-only: the bot reads subscriptions straight from adapter-db when it delivers. */
  pushSubscriptionRepository: PushSubscriptionRepository;
  /** Web-only: browsers whose extension may translate and save for a learner. */
  extensionConnectionRepository: ExtensionConnectionRepository;
  /** Web-only: the extension's short translations, shared between learners. */
  quickTranslationRepository: QuickTranslationRepository;
  /** Web-only: the other sections of the extension's card, shared the same way. */
  quickDetailRepository: QuickDetailRepository;
  /** Web-only: likes of offered videos and channels, and the channels learners recommend. */
  videoFeedbackRepository: VideoFeedbackRepository;
  /** Web-only until the bot shows shared words: the learner's own monster and nickname. */
  learnerProfileRepository: LearnerProfileRepository;
  /** Web-only until the bot shows shared words: who a learner shares words with. */
  friendRepository: FriendRepository;
  /** Web-only: what was done on the Path, for its history. */
  pathJournalRepository: PathJournalRepository;
  /** Web-only: which friends climb together. */
  climbCompanionRepository: ClimbCompanionRepository;
  /** Web-only until the bot shows shared words: the words friends sent each other. */
  sharedWordRepository: SharedWordRepository;
  /** Web-only: whether friends did something since an open page last asked. */
  friendNews: FriendNews;
  /** Web-only: the prepared words shown above the translate box. */
  wordOfDayRepository: WordOfDayRepository;
  /** Web-only: the onboarding's demo words, translated ahead of time. */
  onboardingDemoWordRepository: OnboardingDemoWordRepository;
  /** Web-only: how a learner arranged the extension's card. */
  lookupSectionsRepository: LookupSectionsRepository;
  /** Web-only: words looked up in the extension, for learners who keep them in their account. */
  lookupHistoryRepository: LookupHistoryRepository;
  /** Web-only: the facts behind the card's "what is it". */
  encyclopedia: EncyclopediaPort;
  /** Web-only: throwaway learners an admin tests with. */
  testAccountRepository: TestAccountRepository;
  /** Web-only until the bot gets articles. */
  articleVocabularyRepository: ArticleVocabularyRepository;
  /** Web-only card checkout; absent while the shop has no provider credentials — the page then links to the bot. */
  hostedCheckout?: HostedCheckoutService;
  /** Web-only "Sign in with Google"; absent without GOOGLE_CLIENT_ID. */
  googleLogin?: LoginVerifier;
  /** Web-only: Face ID, fingerprint or device PIN. */
  passkeyRepository: PasskeyRepository;
  /** Wakes the bot for work it would otherwise have to poll for; absent where no bot runs alongside. */
  botSignals?: BotSignalPort;
};
