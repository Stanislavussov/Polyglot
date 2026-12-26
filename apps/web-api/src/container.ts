import {
  generateChat,
  generateObject,
  generateSpeech,
  generateText,
  setAIApiKey,
  setAIModelPriceProvider,
  setAIRequestMetricSink,
  setAIRequestTimeoutProvider,
  transcribeAudio,
} from "@polyglot/adapter-ai";
import { createGoogleVerifier } from "@polyglot/adapter-auth";
import {
  aiRequestLatencyRepository,
  articleVocabularyRepository,
  cardTemplateRepository,
  climbCompanionRepository,
  conversationRepository,
  createContextLookup,
  createWordLanguageSweep,
  extensionConnectionRepository,
  friendRepository,
  getAllLangs,
  getLang,
  getLangDisplay,
  getLangFlag,
  getLangName,
  getLangNativeName,
  getSupportedLangs,
  identityRepository,
  isKnownLang,
  isLanguageCacheLoaded,
  languageDetectionRepository,
  learnerProfileRepository,
  learningMistakeRepository,
  learningPathRepository,
  loadLanguageCache,
  lookupHistoryRepository,
  lookupSectionsRepository,
  momentumRepository,
  normalizeToIso1,
  notificationRepository,
  onboardingDemoWordRepository,
  passkeyRepository,
  pathJournalRepository,
  paymentRepository,
  placementRepository,
  planFeatureAccessRepository,
  productEventRepository,
  progressRepository,
  promoRepository,
  pushSubscriptionRepository,
  quickDetailRepository,
  quickTranslationRepository,
  reportedIssueRepository,
  rewardRepository,
  settingsAdapter,
  sharedDictionaryRepository,
  sharedWordRepository,
  studyContentRepository,
  studyDayRepository,
  studyProgressRepository,
  subscriptionRepository,
  testAccountRepository,
  translationRequestRepository,
  translationTemplateRepository,
  userRepository,
  videoFeedbackRepository,
  videoVocabularyRepository,
  vocabularyDictionaryRepository,
  vocabularyRepository,
  webLoginRepository,
  wordOfDayRepository,
  wordPickerPresetRepository,
  wordPickerRunRepository,
  wordReviewRepository,
} from "@polyglot/adapter-db";
import { directMailFromEnv } from "@polyglot/adapter-mail";
import { comgateFromEnv } from "@polyglot/adapter-payments";
import { wikipedia } from "@polyglot/adapter-wikipedia";
import {
  createFeatureAccess,
  createHostedCheckoutService,
  createMomentumService,
  PLAN_CURRENCY,
  SettingsService,
  withFriendNews,
  withReportMail,
  withReviewRecording,
  withScheduleSignal,
} from "@polyglot/core";
import { createBotSignals } from "@polyglot/infra";
import { createFriendNews } from "./friend-news.js";
import { withFriendReminder } from "./friend-reminder.js";
import type { WebServices } from "./services.js";

/** The production wiring: the same adapters the bot's container uses, minus bot-only surfaces. */
export function createWebServices(): WebServices {
  setAIApiKey(process.env.OPENROUTER_API_KEY ?? null);
  const settings = new SettingsService(settingsAdapter);
  setAIRequestTimeoutProvider(async () => (await settings.getAIGenerationDefaults()).requestTimeoutMs);
  // The same journal the bot writes: without it the website's and the extension's AI spending is seen nowhere.
  setAIRequestMetricSink(aiRequestLatencyRepository.record);
  setAIModelPriceProvider((modelId) => settings.getAIModelPrice(modelId));
  // Same service the bot builds, so web efforts land in the same journal under the same keys.
  const getTimezone = async (userId: number) => (await userRepository.getSettings(userId))?.timezone ?? "UTC";
  const momentumService = createMomentumService({
    momentumRepository,
    getMotivationConfig: () => settings.getMotivationConfig(),
    getTimezone,
  });

  const provider = comgateFromEnv(process.env);
  const hostedCheckout = provider
    ? createHostedCheckoutService({
        provider,
        payments: paymentRepository,
        subscriptions: subscriptionRepository,
        users: userRepository,
        // The catalog's price is what the page shows, so it is what the card is charged.
        priceOf: async (plan) => {
          const cents = (await settings.getPlanLimits()).find((row) => row.name === plan)?.priceUsdCents;
          return cents ? { amountMinor: cents, currency: PLAN_CURRENCY } : null;
        },
      })
    : undefined;

  const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const botSignals = createBotSignals(process.env.BOT_INTERNAL_URL);
  const friendNews = createFriendNews();
  const social = withFriendNews(
    { friendRepository, sharedWordRepository, sharedDictionaryRepository, rewardRepository, climbCompanionRepository },
    friendNews,
  );

  return {
    ...(hostedCheckout && { hostedCheckout }),
    ...(googleClientId && { googleLogin: createGoogleVerifier(googleClientId) }),
    momentumService,
    botSignals,
    ...withScheduleSignal({ userRepository, notificationRepository }, () => botSignals.send("notification-schedule")),
    identityRepository,
    testAccountRepository,
    webLoginRepository,
    passkeyRepository,
    vocabularyRepository,
    vocabularyDictionaryRepository,
    ...social,
    sharedWordRepository: withFriendReminder(social.sharedWordRepository, { friendNews, botSignals }),
    friendNews,
    wordReviewRepository: withReviewRecording(wordReviewRepository, () => momentumService),
    translationRequestRepository,
    languageDetectionRepository,
    translationTemplateRepository,
    subscriptionRepository,
    productEventRepository,
    settings,
    featureAccess: createFeatureAccess({
      settings,
      planFeatureAccess: planFeatureAccessRepository,
      grants: promoRepository,
      testAccounts: testAccountRepository,
    }),
    promoRepository,
    cardTemplateRepository,
    pushSubscriptionRepository,
    extensionConnectionRepository,
    quickTranslationRepository,
    quickDetailRepository,
    lookupHistoryRepository,
    learnerProfileRepository,
    lookupSectionsRepository,
    wordOfDayRepository,
    onboardingDemoWordRepository,
    encyclopedia: wikipedia,
    articleVocabularyRepository,
    reportedIssueRepository: withReportMail(reportedIssueRepository, directMailFromEnv(process.env)),
    conversationRepository,
    learningMistakeRepository,
    studyContentRepository,
    studyProgressRepository,
    learningPathRepository,
    progressRepository,
    studyDayRepository,
    pathJournalRepository,
    placementRepository,
    videoFeedbackRepository,
    videoVocabularyRepository,
    wordPickerPresetRepository,
    wordPickerRunRepository,
    contextLookup: createContextLookup(),
    wordLanguageSweep: createWordLanguageSweep(),
    languageCache: {
      loadLanguageCache,
      isLanguageCacheLoaded,
      getLang,
      getAllLangs,
      getSupportedLangs,
      getLangName,
      getLangNativeName,
      getLangFlag,
      getLangDisplay,
      isKnownLang,
      normalizeToIso1,
    },
    ai: {
      generateObject,
      generateText,
      generateChat,
      generateSpeech: (options) => generateSpeech(options),
      transcribe: (options) => transcribeAudio(options),
    },
  };
}
