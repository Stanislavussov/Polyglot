import type { MotivationConfig } from "../modules/momentum/momentum.types.js";
import type { AIModel } from "./ai.port.js";
import type { SubscriptionPlan } from "./user.repository.js";

/** How a plan's video allowance is counted. `none` = video feature unavailable. */
export type VideoWindow = "none" | "lifetime" | "monthly";

export interface PlanLimitConfig {
  name: string;
  label: string;
  /** Max top-level translations per calendar month (UTC). null = unlimited */
  translationLimit: number | null;
  creditCost: number;
  /** Max video analyses within `videoWindow`. null = unlimited */
  videoLimit: number | null;
  videoWindow: VideoWindow;
  /** Max mentor turns per day (UTC window). null = unlimited */
  mentorDailyLimit: number | null;
  /** Max grammar checks per day (UTC window). null = unlimited, 0 = not in the plan. */
  grammarCheckDailyLimit: number | null;
  /**
   * Daily credit ceiling — the safety guard every account obeys. `null` means the
   * built-in default (`DEFAULT_DAILY_CREDIT_CEILING`), never "no ceiling", and so
   * does an absent field: optional so a config assembled before this column
   * existed reads as "use the default" rather than failing to typecheck into
   * something that could not be enforced.
   */
  dailyCreditCeiling?: number | null;
  /** Display price in US cents for the upgrade screen. null = not for sale. */
  priceUsdCents: number | null;
  isActive: boolean;
  isDefault: boolean;
}

export interface AIGenerationDefaults {
  maxTokens: number;
  temperature: number;
  frequencyPenalty: number;
  maxRetries: number;
  /**
   * Wall-clock budget in ms for a single AI call (including retries) before it
   * is aborted. Keep below the bot's 20 s loader guard so the adapter cancels
   * first and the user still sees the "taking longer" fallback.
   */
  requestTimeoutMs: number;
}

export interface SrsConfig {
  minEaseFactor: number;
  defaultEaseFactor: number;
}

export interface NotificationDefaults {
  defaultTime: string;
  defaultType: "suggested" | "srs" | "contextual" | "expressions";
  inactivityDays: number;
  /** Max number of daily notification times a user can configure. */
  notificationTimesLimit: number;
}

export interface DictionaryConfig {
  /** Cards in one review session: due cards first, topped up with practice-ahead ones. */
  flashcardLimit: number;
}

export interface TranslationPresetConfig {
  name: string;
  label: string;
  config: {
    synonyms: boolean;
    examples: boolean;
    alternatives: boolean;
    equivalentNote: boolean;
    connotationWarning: boolean;
  };
  isActive: boolean;
}

export interface VideoVocabularyConfig {
  monthlyLimit: number;
  /** Floor for the per-video phrase target (used for short videos). */
  minPhrases: number;
  /** Ceiling for the per-video phrase target (used for long videos). */
  maxPhrases: number;
  extractionModelId: string;
}

/**
 * Text-to-speech settings for the pronunciation button on translation cards.
 *
 * `modelId` lives here rather than in a constant for the reason Task 73 records:
 * a hardcoded slug OpenRouter rejects is unfixable without a redeploy. An empty
 * `modelId` is treated the same as `enabled: false` — there is nothing to call.
 */
export interface TtsConfig {
  /** Master switch. The pronunciation button is not rendered when false. */
  enabled: boolean;
  /** OpenRouter speech model id, e.g. "google/gemini-3.1-flash-tts-preview". */
  modelId: string;
  /** Voice name for models that expose one; empty string when the model has none. */
  voice: string;
  /** Hard cap on characters sent for synthesis. Longer text is refused, not truncated. */
  maxChars: number;
}

/**
 * Speech-to-text settings for voice message translation (Task 80).
 *
 * Mirrors `TtsConfig`'s empty-model-means-disabled convention: `modelId` lives
 * here rather than a constant so a bad slug is fixable without a redeploy, and an
 * empty `modelId` means the same thing as `enabled: false` (see
 * `pronunciation.service.ts:74` for the same rule on the TTS side).
 */
export interface SttConfig {
  /** Master switch. Voice message handling is not offered when false. */
  enabled: boolean;
  /** OpenRouter speech-to-text model id. Empty string = feature disabled. */
  modelId: string;
  /** Hard cap on voice message duration accepted for transcription. */
  maxDurationSec: number;
}

/**
 * Mentor-chat settings (mentor MVP follow-up).
 *
 * Unlike TTS/STT, an empty `modelId` does NOT disable the feature — mentor has
 * its own entitlement gate. Empty means "follow the regular resolution chain"
 * (plan-routed model → global default → fallback), so wiping the field can
 * never silently kill mentor; it just makes it answer with the default model.
 */
export interface MentorConfig {
  /** OpenRouter chat model id for mentor turns. Empty string = use the default chain. */
  modelId: string;
  /** Max output tokens per mentor answer. */
  maxTokens: number;
}

/**
 * Live voice conversation (Task 90). Every model id lives here so a slug OpenRouter
 * rejects is fixable without a redeploy, as for TTS/STT (Task 73).
 */
export interface ConversationConfig {
  /** Transcribes the learner's turn; must keep their mistakes (see the voice benchmark). */
  sttModelId: string;
  /** Tried when sttModelId fails, so a rejected slug degrades the call instead of ending it. Empty = none. */
  sttFallbackModelId: string;
  /** Transcriber per learning language (ISO 639-1), for a language sttModelId hears badly. */
  sttModelByLang: Record<string, string>;
  /** The tutor's replies. Empty = the mentor model chain. */
  chatModelId: string;
  /** End-of-turn check and the live mistake check: cheap and fast. */
  checkModelId: string;
  /**
   * Reads each transcript against the tutor's question and repairs mis-heard words before
   * anything else sees it. It runs ahead of the reply, so it must be fast. Empty = off.
   */
  repairModelId: string;
  /** Post-call review: runs once per conversation, so it may be the stronger model. Empty = chatModelId. */
  reviewModelId: string;
  ttsModelId: string;
  /** Voices the learner can pick from; the first is the default. */
  voices: string[];
  /** Model and voice per learning language, for a language ttsModelId speaks badly or not at all. */
  ttsByLang: Record<string, { modelId: string; voice: string }>;
  /** Voiced with this model and voice when the chosen one fails. Empty model = none. */
  ttsFallbackModelId: string;
  ttsFallbackVoice: string;
  /** Send U+0301 stress marks to the TTS. Off until the benchmark shows the voice obeys them. */
  ttsStressMarks: boolean;
  /** Silence after which the browser sends what it has. Work starts then; the voice waits for a longer silence. */
  pauseMs: number;
  /** Silence after an unfinished turn before the tutor offers help. */
  helpAfterMs: number;
  /** Longest single recording the server accepts. */
  maxTurnSec: number;
  /** The tutor wraps up after this many minutes of speech in one conversation. */
  maxSessionMin: number;
  /** Minutes of speech per calendar month (UTC) by plan name. null = unlimited; a missing plan = 0. */
  minutesPerMonth: Record<string, number | null>;
  /**
   * Recorded lessons with a human teacher per calendar month (UTC) by plan name (Task 92), counted
   * apart from the minutes above. null = unlimited; a missing plan = 0, so no lessons.
   */
  lessonsPerMonth: Record<string, number | null>;
}

/**
 * The browser extension's quick translation (Task 94): one word, one short answer, its own
 * allowance, so heavy reading never uses up the learner's normal translations.
 */
export interface QuickLookupConfig {
  /** OpenRouter model id. Empty = the regular translate model chain, never "disabled". */
  modelId: string;
  /** AI-answered lookups per day by plan name. null = the shared safety cap only; a missing plan = 0. */
  dailyByPlan: Record<string, number | null>;
}

/** Words from a photo on the website: one photo, one AI answer, counted by an allowance of its own. */
export interface PhotoWordsConfig {
  /** OpenRouter model id; it must accept images. Empty = the regular translate model chain. */
  modelId: string;
  /** Photos per day by plan name. null = the shared safety cap only; a missing plan = 0. */
  dailyByPlan: Record<string, number | null>;
}

/** A photo translated on the photo itself. Which plans have it is the feature key `photoTranslate`, not a number here. */
export interface PhotoTranslateConfig {
  /** OpenRouter model id; it must accept images. Empty = the regular translate model chain. */
  modelId: string;
  /** Photos per day by plan name, for whoever has the feature. null = the safety cap only; a missing plan = 0. */
  dailyByPlan: Record<string, number | null>;
}

/** "Explain it to the monster": one description, counted by an allowance of its own. */
export interface WordExplainConfig {
  /** OpenRouter model id. Empty = the regular translate model chain. */
  modelId: string;
  /** Descriptions per day by plan name. null = the shared safety cap only; a missing plan = 0. */
  dailyByPlan: Record<string, number | null>;
}

/** Describing a meme: one description, counted by an allowance of its own. */
export interface MemeTalkConfig {
  /** OpenRouter model id. Empty = the regular translate model chain. */
  modelId: string;
  /** Descriptions per day by plan name. null = the shared safety cap only; a missing plan = 0. */
  dailyByPlan: Record<string, number | null>;
}

export interface SettingsPort {
  getPlanLimits(): Promise<PlanLimitConfig[]>;
  getPlanLimit(plan: SubscriptionPlan): Promise<PlanLimitConfig | null>;
  getAIModels(): Promise<AIModel[]>;
  getEnabledAIModels(): Promise<AIModel[]>;
  getDefaultAIModel(): Promise<string | null>;
  /** The model explicitly routed to this plan (`rate_limit_plans.ai_model_id`), or null to use the global default. */
  getDefaultAIModelForPlan(plan: SubscriptionPlan): Promise<string | null>;
  /**
   * Admin-chosen model the AI failover retries on after the primary fails.
   * `null` when no enabled model carries the flag — the caller then falls back to
   * its own emergency constant instead of skipping failover.
   */
  getFallbackAIModel(): Promise<string | null>;
  getAIGenerationDefaults(): Promise<AIGenerationDefaults>;
  getSrsConfig(): Promise<SrsConfig>;
  getNotificationDefaults(): Promise<NotificationDefaults>;
  getDictionaryConfig(): Promise<DictionaryConfig>;
  getTranslationPresets(): Promise<TranslationPresetConfig[]>;
  getVideoVocabularyConfig(): Promise<VideoVocabularyConfig>;
  getTtsConfig(): Promise<TtsConfig>;
  getSttConfig(): Promise<SttConfig>;
  getMentorConfig(): Promise<MentorConfig>;
  getConversationConfig(): Promise<ConversationConfig>;
  getQuickLookupConfig(): Promise<QuickLookupConfig>;
  /** Who each feature starts with, by feature: a plan's name or a role, or nobody while it is switched off (`withSwitches`). */
  getFeatureGroups(): Promise<Readonly<Record<string, string>>>;
  getPhotoWordsConfig(): Promise<PhotoWordsConfig>;
  getPhotoTranslateConfig(): Promise<PhotoTranslateConfig>;
  getWordExplainConfig(): Promise<WordExplainConfig>;
  getMemeTalkConfig(): Promise<MemeTalkConfig>;
  getMotivationConfig(): Promise<MotivationConfig>;
}
