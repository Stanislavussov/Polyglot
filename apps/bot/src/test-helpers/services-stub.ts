/**
 * Shared `ctx.services` stub builder for bot tests (Fable T22/B7).
 *
 * Before this, a scene/helper test either hand-wrote a
 * `vi.mock("@polyglot/adapter-db")` factory (coupling the test to the
 * adapter's full export surface and its dist build — one new adapter
 * export broke every mock) or copy-pasted a bespoke `ctx.services` object
 * literal (the free-tier `getPlanLimit` stub alone was duplicated
 * verbatim across translate-mode test files). `createServicesStub` builds
 * an inert `ServiceContainer` instead: every repository method is an
 * auto-mocked `vi.fn()` that resolves to `undefined` until a test
 * overrides it, so a test only has to describe the handful of calls it
 * actually exercises.
 */
import type { ServiceContainer } from "@polyglot/core";
import { vi } from "vitest";

/** Returns a Proxy where every accessed property resolves to a memoized `vi.fn()`. */
function autoMockObject<T extends object>(): T {
  const cache = new Map<PropertyKey, ReturnType<typeof vi.fn>>();
  return new Proxy({} as T, {
    get(_target, prop) {
      const existing = cache.get(prop);
      if (existing) return existing;
      const fn = vi.fn();
      cache.set(prop, fn);
      return fn;
    },
  });
}

/** Default free-tier plan limit — mirrors the seeded `free` plan (Task 84 limits). Override per test as needed. */
export const DEFAULT_PLAN_LIMIT: NonNullable<Awaited<ReturnType<ServiceContainer["settings"]["getPlanLimit"]>>> = {
  name: "free",
  label: "Free",
  translationLimit: 30,
  creditCost: 1,
  videoLimit: 0,
  videoWindow: "none",
  mentorDailyLimit: null,
  grammarCheckDailyLimit: 5,
  dailyCreditCeiling: null,
  priceUsdCents: null,
  isActive: true,
  isDefault: true,
};

/**
 * Settings stub for hand-built `ctx.services` objects: a CONFIGURED system.
 * Model resolution now reads every model id from the DB, so a context without a
 * settings port fails with AIModelNotConfiguredError instead of silently using a
 * hardcoded model — tests must describe the configured state like production does.
 */
export function createSettingsStub(): ServiceContainer["settings"] {
  return {
    getPlanLimits: vi.fn().mockResolvedValue([DEFAULT_PLAN_LIMIT]),
    getPlanLimit: vi.fn().mockResolvedValue(DEFAULT_PLAN_LIMIT),
    getAIModels: vi.fn().mockResolvedValue([]),
    getEnabledAIModels: vi.fn().mockResolvedValue([]),
    getDefaultAIModel: vi.fn().mockResolvedValue("openai/gpt-5-nano"),
    getDefaultAIModelForPlan: vi.fn().mockResolvedValue("openai/gpt-5-nano"),
    getFallbackAIModel: vi.fn().mockResolvedValue(null),
    getAIGenerationDefaults: vi
      .fn()
      .mockResolvedValue({ maxTokens: 4096, temperature: 0.3, frequencyPenalty: 0.5, maxRetries: 2 }),
    getSrsConfig: vi.fn().mockResolvedValue({ minEaseFactor: 1.3, defaultEaseFactor: 2.5 }),
    getNotificationDefaults: vi
      .fn()
      .mockResolvedValue({ defaultTime: "19:00", defaultType: "srs", inactivityDays: 14, notificationTimesLimit: 12 }),
    getDictionaryConfig: vi.fn().mockResolvedValue({ flashcardLimit: 10 }),
    getTranslationPresets: vi.fn().mockResolvedValue([]),
    getVideoVocabularyConfig: vi.fn().mockResolvedValue({
      monthlyLimit: 3,
      minPhrases: 15,
      maxPhrases: 40,
      extractionModelId: "google/gemini-3.1-flash-lite",
    }),
    // Mirrors the shipped default (on, with a working model) so hand-built contexts
    // describe the configured system the way production is configured.
    getTtsConfig: vi
      .fn()
      .mockResolvedValue({ enabled: true, modelId: "x-ai/grok-voice-tts-1.0", voice: "eve", maxChars: 200 }),
    getSttConfig: vi
      .fn()
      .mockResolvedValue({ enabled: true, modelId: "openai/whisper-large-v3-turbo", maxDurationSec: 60 }),
    // Empty modelId = follow the default chain, so stubbed contexts keep resolving
    // through getDefaultAIModel like production does without an override.
    getMentorConfig: vi.fn().mockResolvedValue({ modelId: "", maxTokens: 700 }),
    getFeatureGroups: vi.fn().mockResolvedValue({}),
    getQuickLookupConfig: vi.fn().mockResolvedValue({ modelId: "", dailyByPlan: {} }),
    getPhotoWordsConfig: vi.fn().mockResolvedValue({ modelId: "", dailyByPlan: {} }),
    getPhotoTranslateConfig: vi.fn().mockResolvedValue({ modelId: "", dailyByPlan: {} }),
    getWordExplainConfig: vi.fn().mockResolvedValue({ modelId: "", dailyByPlan: {} }),
    getMemeTalkConfig: vi.fn().mockResolvedValue({ modelId: "", dailyByPlan: {} }),
    // A literal, not core's default: many bot tests mock @polyglot/core wholesale.
    getConversationConfig: vi.fn().mockResolvedValue({
      sttModelId: "openai/whisper-large-v3",
      chatModelId: "",
      checkModelId: "google/gemini-3.1-flash-lite",
      repairModelId: "",
      reviewModelId: "",
      ttsModelId: "x-ai/grok-voice-tts-1.0",
      voices: ["eve"],
      ttsStressMarks: false,
      pauseMs: 500,
      helpAfterMs: 8000,
      maxTurnSec: 60,
      maxSessionMin: 20,
      minutesPerMonth: { free: 3, plus: 60, pro: 300, unlimited: null },
      lessonsPerMonth: { pro: 8, unlimited: null },
    }),
    // Mirrors the shipped kill switch: recording on, every visible surface off.
    getMotivationConfig: vi.fn().mockResolvedValue({
      recordingEnabled: true,
      enabled: false,
      praiseEnabled: false,
      recoveryEnabled: false,
    }),
  };
}

/**
 * Inert momentum service. Not an `autoMockObject`: every call site treats `record`
 * as thenable, and a bare `vi.fn()` returning `undefined` would throw at the first
 * `.then`/`await` instead of doing nothing.
 */
function createMomentumServiceStub(): ServiceContainer["momentumService"] {
  return {
    record: vi.fn().mockResolvedValue({ inserted: true, weight: 1 }),
    getSnapshot: vi.fn().mockResolvedValue({
      score: 0,
      at: new Date(0),
      band: "resting",
      lastSeenAt: null,
      lastPraiseAt: null,
      lastRecoveryAt: null,
    }),
    decideRecovery: vi.fn().mockResolvedValue({ show: false }),
    markRecoveryShown: vi.fn().mockResolvedValue(undefined),
    touchSeen: vi.fn().mockResolvedValue(undefined),
    decidePraise: vi.fn().mockResolvedValue({ suppressed: "killswitch" }),
    markPraiseShown: vi.fn().mockResolvedValue(false),
    countActiveDays: vi.fn().mockResolvedValue(0),
  };
}

/**
 * Build a `ServiceContainer` stub for injecting into a mock `BotContext`.
 * Pass `overrides` for the repositories/ports your test actually drives —
 * everything else is an auto-mocked no-op that never touches a real adapter.
 */
export function createServicesStub(overrides: Partial<ServiceContainer> = {}): ServiceContainer {
  const base: ServiceContainer = {
    userRepository: autoMockObject<ServiceContainer["userRepository"]>(),
    identityRepository: autoMockObject<ServiceContainer["identityRepository"]>(),
    webLoginRepository: autoMockObject<ServiceContainer["webLoginRepository"]>(),
    vocabularyRepository: autoMockObject<ServiceContainer["vocabularyRepository"]>(),
    rewardRepository: autoMockObject<ServiceContainer["rewardRepository"]>(),
    sharedDictionaryRepository: {
      ...autoMockObject<ServiceContainer["sharedDictionaryRepository"]>(),
      findByDictionary: vi.fn(async () => null),
    },
    quickTranslationRepository: autoMockObject<ServiceContainer["quickTranslationRepository"]>(),
    vocabularyDictionaryRepository: autoMockObject<ServiceContainer["vocabularyDictionaryRepository"]>(),
    translationTemplateRepository: autoMockObject<ServiceContainer["translationTemplateRepository"]>(),
    cardTemplateRepository: autoMockObject<ServiceContainer["cardTemplateRepository"]>(),
    notificationTemplateRepository: autoMockObject<ServiceContainer["notificationTemplateRepository"]>(),
    wordReviewRepository: autoMockObject<ServiceContainer["wordReviewRepository"]>(),
    conversationRepository: autoMockObject<ServiceContainer["conversationRepository"]>(),
    learningPathRepository: autoMockObject<ServiceContainer["learningPathRepository"]>(),
    studyContentRepository: autoMockObject<ServiceContainer["studyContentRepository"]>(),
    studyProgressRepository: autoMockObject<ServiceContainer["studyProgressRepository"]>(),
    progressRepository: autoMockObject<ServiceContainer["progressRepository"]>(),
    studyDayRepository: autoMockObject<ServiceContainer["studyDayRepository"]>(),
    placementRepository: autoMockObject<ServiceContainer["placementRepository"]>(),
    learningMistakeRepository: autoMockObject<ServiceContainer["learningMistakeRepository"]>(),
    ttsCacheRepository: autoMockObject<ServiceContainer["ttsCacheRepository"]>(),
    notificationRepository: autoMockObject<ServiceContainer["notificationRepository"]>(),
    mentorMessageRepository: autoMockObject<ServiceContainer["mentorMessageRepository"]>(),
    momentumService: createMomentumServiceStub(),
    progressService: {
      getProgressView: vi.fn().mockResolvedValue(null),
    },
    onboardingDemoCardRepository: autoMockObject<ServiceContainer["onboardingDemoCardRepository"]>(),
    translationRequestRepository: autoMockObject<ServiceContainer["translationRequestRepository"]>(),
    languageDetectionRepository: autoMockObject<ServiceContainer["languageDetectionRepository"]>(),
    // Not an `autoMockObject`: `trackProductEvent` chains `.catch` on the returned
    // promise, and a bare `vi.fn()` returning `undefined` would throw there.
    productEventRepository: {
      record: vi.fn().mockResolvedValue(undefined),
      countForUser: vi.fn().mockResolvedValue(0),
      lastPractised: vi.fn(async () => []),
    },
    promoRepository: autoMockObject<ServiceContainer["promoRepository"]>(),
    requestTimingRepository: autoMockObject<ServiceContainer["requestTimingRepository"]>(),
    reportedIssueRepository: autoMockObject<ServiceContainer["reportedIssueRepository"]>(),
    languageCache: autoMockObject<ServiceContainer["languageCache"]>(),
    ai: autoMockObject<ServiceContainer["ai"]>(),
    settings: createSettingsStub(),
    contextLookup: vi.fn().mockResolvedValue([]),
    wordLanguageSweep: vi.fn().mockResolvedValue([]),
    videoVocabularyRepository: autoMockObject<NonNullable<ServiceContainer["videoVocabularyRepository"]>>(),
    wordPickerPresetRepository: autoMockObject<ServiceContainer["wordPickerPresetRepository"]>(),
    wordPackRepository: autoMockObject<ServiceContainer["wordPackRepository"]>(),
    wordPickerRunRepository: autoMockObject<ServiceContainer["wordPickerRunRepository"]>(),
  };

  return { ...base, ...overrides };
}
