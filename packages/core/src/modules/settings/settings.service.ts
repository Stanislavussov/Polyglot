import type { AIModel } from "../../ports/ai.port.js";
import type {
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
  SrsConfig,
  SttConfig,
  TranslationPresetConfig,
  TtsConfig,
  VideoVocabularyConfig,
  WordExplainConfig,
} from "../../ports/settings.port.js";
import type { SubscriptionPlan } from "../../ports/user.repository.js";
import type { MotivationConfig } from "../momentum/momentum.types.js";
import { AI_GENERATION_DEFAULTS } from "./ai-defaults.schema.js";

const CACHE_TTL_MS = 60_000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/** Mirrors the seeded plans (`apps/admin-api/src/seed.ts`) — keep the two in step. */
const FALLBACK_PLAN_LIMITS: PlanLimitConfig[] = [
  {
    name: "free",
    label: "Free",
    translationLimit: 10,
    creditCost: 1,
    videoLimit: 0,
    videoWindow: "none",
    mentorDailyLimit: 0,
    grammarCheckDailyLimit: 5,
    dailyCreditCeiling: null,
    priceUsdCents: null,
    isActive: true,
    isDefault: true,
  },
  {
    name: "plus",
    label: "Plus",
    translationLimit: null,
    creditCost: 1,
    videoLimit: 20,
    videoWindow: "monthly",
    mentorDailyLimit: 30,
    grammarCheckDailyLimit: 50,
    dailyCreditCeiling: null,
    priceUsdCents: 500,
    isActive: true,
    isDefault: false,
  },
  {
    name: "pro",
    label: "Pro",
    translationLimit: null,
    creditCost: 1,
    videoLimit: null,
    videoWindow: "monthly",
    mentorDailyLimit: null,
    grammarCheckDailyLimit: null,
    dailyCreditCeiling: null,
    priceUsdCents: 1000,
    isActive: true,
    isDefault: false,
  },
  {
    name: "unlimited",
    label: "Unlimited",
    translationLimit: null,
    creditCost: 1,
    videoLimit: null,
    videoWindow: "monthly",
    mentorDailyLimit: null,
    grammarCheckDailyLimit: null,
    dailyCreditCeiling: null,
    priceUsdCents: null,
    isActive: true,
    isDefault: false,
  },
];

const FALLBACK_AI_MODELS: AIModel[] = [
  {
    id: "openai/gpt-4o",
    name: "GPT-4o",
    provider: "openai",
    maxTokens: 16_384,
    costPer1kInput: 0.0025,
    costPer1kOutput: 0.01,
  },
  {
    id: "openai/gpt-4o-mini",
    name: "GPT-4o Mini",
    provider: "openai",
    maxTokens: 16_384,
    costPer1kInput: 0.00015,
    costPer1kOutput: 0.0006,
  },
  {
    id: "openai/gpt-5-nano",
    name: "GPT-5 Nano",
    provider: "openai",
    maxTokens: 16_384,
    costPer1kInput: 0.0001,
    costPer1kOutput: 0.0004,
  },
  {
    id: "anthropic/claude-sonnet-4-20250514",
    name: "Claude Sonnet 4",
    provider: "anthropic",
    maxTokens: 8_192,
    costPer1kInput: 0.003,
    costPer1kOutput: 0.015,
  },
  {
    id: "anthropic/claude-haiku-3.5",
    name: "Claude 3.5 Haiku",
    provider: "anthropic",
    maxTokens: 8_192,
    costPer1kInput: 0.0008,
    costPer1kOutput: 0.004,
  },
  {
    id: "google/gemini-2.5-pro",
    name: "Gemini 2.5 Pro",
    provider: "google",
    maxTokens: 65_536,
    costPer1kInput: 0.00125,
    costPer1kOutput: 0.01,
  },
  {
    id: "google/gemini-2.5-flash",
    name: "Gemini 2.5 Flash",
    provider: "google",
    maxTokens: 65_536,
    costPer1kInput: 0.00015,
    costPer1kOutput: 0.0006,
  },
];

// Single source of truth for the defaults lives with the read-boundary validator.
const FALLBACK_AI_DEFAULTS: AIGenerationDefaults = AI_GENERATION_DEFAULTS;

const FALLBACK_SRS: SrsConfig = { minEaseFactor: 1.3, defaultEaseFactor: 2.5 };

const FALLBACK_NOTIFICATIONS: NotificationDefaults = {
  defaultTime: "19:00",
  defaultType: "srs",
  inactivityDays: 14,
  notificationTimesLimit: 12,
};

/**
 * The one TTS default: the db adapter reads it for a missing `tts` row, and this service when the port is unreachable.
 *
 * Gemini 3.8 Flash Lite, chosen by the owner's wish for a voice that is newer than Grok's and far cheaper than Eleven v4
 * ($80 per 1M characters). Probed live on 2026-12-26 in all 11 learning languages: understood as well as Grok, better than
 * the other models at Grok's price. It bills seconds of sound: about $12 per 1M characters, about $25 from 2027-01-01.
 */
const FALLBACK_TTS: TtsConfig = {
  enabled: true,
  modelId: "google/gemini-3.8-flash-lite-tts",
  voice: "Aoede",
  maxChars: 200,
};

/**
 * STT is on by default. Kept byte-identical to `DEFAULTS.stt` in the db adapter —
 * this copy is the last-resort fallback when the settings port itself is
 * unreachable, so the two disagreeing would mean voice-message handling silently
 * changes behaviour during a database blip. Verified against the live API on
 * 2026-08-23: OpenRouter's `/audio/transcriptions` accepts OGG/Opus (Telegram's
 * voice format) directly and transcribed ru/kk/de correctly at ~$0.0002/min.
 */
const FALLBACK_STT: SttConfig = {
  enabled: true,
  // Full large-v3, not -turbo — turbo drifted spoken Russian into an English
  // translation on real phone audio (see settings-adapter.ts DEFAULTS.stt).
  modelId: "openai/whisper-large-v3",
  maxDurationSec: 60,
};

/**
 * Mentor answers with a smarter model than the translate pipeline: a mentor turn
 * is a free-form grammar explanation, where the flash-lite default reads flat.
 * Kept byte-identical to `DEFAULTS.mentor` in the db adapter — this copy is the
 * last-resort fallback when the settings port itself is unreachable. An empty
 * modelId means "follow the plan-default-fallback chain", never "disabled".
 * gemini-3.7-flash picked 2026-08-24: mid-tier quality at $0.375/$1.875 per 1M
 * (~1.5x the flash-lite default), strong multilingual coverage, chat-fast.
 */
const FALLBACK_MENTOR: MentorConfig = {
  modelId: "google/gemini-3.7-flash",
  maxTokens: 700,
};

const FALLBACK_DICTIONARY: DictionaryConfig = {
  flashcardLimit: 10,
};

const FALLBACK_PRESETS: TranslationPresetConfig[] = [
  {
    name: "full",
    label: "Full Output",
    config: {
      synonyms: true,
      examples: true,
      alternatives: true,
      equivalentNote: true,
      connotationWarning: true,
    },
    isActive: true,
  },
  {
    name: "reliable",
    label: "Reliable Output",
    config: {
      synonyms: false,
      examples: false,
      alternatives: false,
      equivalentNote: false,
      connotationWarning: false,
    },
    isActive: true,
  },
  {
    name: "minimal",
    label: "Minimal Output",
    config: {
      synonyms: false,
      examples: false,
      alternatives: false,
      equivalentNote: false,
      connotationWarning: false,
    },
    isActive: true,
  },
  {
    name: "notification",
    label: "Notification Output",
    config: {
      synonyms: false,
      examples: true,
      alternatives: false,
      equivalentNote: false,
      connotationWarning: false,
    },
    isActive: true,
  },
  {
    name: "sentence",
    label: "Sentence Output",
    config: {
      synonyms: false,
      examples: false,
      alternatives: false,
      equivalentNote: false,
      connotationWarning: false,
    },
    isActive: true,
  },
];

export class SettingsService implements SettingsPort {
  private port: SettingsPort;
  private cache = new Map<string, CacheEntry<unknown>>();

  constructor(port: SettingsPort) {
    this.port = port;
  }

  private getCached<T>(key: string): T | null {
    const entry = this.cache.get(key) as CacheEntry<T> | undefined;
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    return entry.value;
  }

  private setCache<T>(key: string, value: T): void {
    this.cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  }

  invalidate(key?: string): void {
    if (key) {
      this.cache.delete(key);
    } else {
      this.cache.clear();
    }
  }

  async getPlanLimits(): Promise<PlanLimitConfig[]> {
    const cached = this.getCached<PlanLimitConfig[]>("planLimits");
    if (cached) return cached;
    const dbPlans = await this.port.getPlanLimits();
    const result = dbPlans.length > 0 ? dbPlans : FALLBACK_PLAN_LIMITS;
    this.setCache("planLimits", result);
    return result;
  }

  async getPlanLimit(plan: SubscriptionPlan): Promise<PlanLimitConfig | null> {
    const plans = await this.getPlanLimits();
    return plans.find((p) => p.name === plan) ?? null;
  }

  async getAIModels(): Promise<AIModel[]> {
    const cached = this.getCached<AIModel[]>("aiModels");
    if (cached) return cached;
    const dbModels = await this.port.getAIModels();
    const result = dbModels.length > 0 ? dbModels : FALLBACK_AI_MODELS;
    this.setCache("aiModels", result);
    return result;
  }

  /** For pricing a finished call; null when the admin panel does not know the model. */
  async getAIModelPrice(modelId: string): Promise<Pick<AIModel, "costPer1kInput" | "costPer1kOutput"> | null> {
    return (await this.getAIModels()).find((model) => model.id === modelId) ?? null;
  }

  async getEnabledAIModels(): Promise<AIModel[]> {
    const cached = this.getCached<AIModel[]>("enabledAIModels");
    if (cached) return cached;
    const dbModels = await this.port.getEnabledAIModels();
    const result = dbModels.length > 0 ? dbModels : FALLBACK_AI_MODELS;
    this.setCache("enabledAIModels", result);
    return result;
  }

  /**
   * DB only. When no model is flagged as default the chain continues to the
   * admin-set fallback model — also a DB row — and ends at `null`. A hardcoded
   * model id here used to hide an empty/misconfigured `ai_models` table behind a
   * slug nobody could change without a redeploy; callers now decide what an
   * unconfigured system means for them.
   */
  async getDefaultAIModel(): Promise<string | null> {
    const cached = this.getCached<string>("defaultAIModel");
    if (cached) return cached;
    const result = (await this.port.getDefaultAIModel()) ?? (await this.port.getFallbackAIModel());
    if (result) this.setCache("defaultAIModel", result);
    return result;
  }

  async getDefaultAIModelForPlan(plan: SubscriptionPlan): Promise<string | null> {
    const cacheKey = `defaultAIModel:${plan}`;
    const cached = this.getCached<string>(cacheKey);
    if (cached) return cached;
    const dbDefault = await this.port.getDefaultAIModelForPlan(plan);
    const result = dbDefault ?? (await this.getDefaultAIModel());
    if (result) this.setCache(cacheKey, result);
    return result;
  }

  /**
   * Cached like the other model reads. A `null` result (no enabled model flagged
   * as fallback) is deliberately NOT cached: it is the unconfigured state, and the
   * next read should pick up an admin flagging one without waiting out the TTL.
   */
  async getFallbackAIModel(): Promise<string | null> {
    const cached = this.getCached<string>("fallbackAIModel");
    if (cached) return cached;
    const dbFallback = await this.port.getFallbackAIModel();
    if (dbFallback) this.setCache("fallbackAIModel", dbFallback);
    return dbFallback;
  }

  async getAIGenerationDefaults(): Promise<AIGenerationDefaults> {
    const cached = this.getCached<AIGenerationDefaults>("aiDefaults");
    if (cached) return cached;
    const dbDefaults = await this.port.getAIGenerationDefaults();
    this.setCache("aiDefaults", dbDefaults);
    return dbDefaults;
  }

  async getSrsConfig(): Promise<SrsConfig> {
    const cached = this.getCached<SrsConfig>("srsConfig");
    if (cached) return cached;
    const dbConfig = await this.port.getSrsConfig();
    this.setCache("srsConfig", dbConfig);
    return dbConfig;
  }

  async getNotificationDefaults(): Promise<NotificationDefaults> {
    const cached = this.getCached<NotificationDefaults>("notifDefaults");
    if (cached) return cached;
    const dbDefaults = await this.port.getNotificationDefaults();
    this.setCache("notifDefaults", dbDefaults);
    return dbDefaults;
  }

  async getDictionaryConfig(): Promise<DictionaryConfig> {
    const cached = this.getCached<DictionaryConfig>("dictionaryConfig");
    if (cached) return cached;
    const dbConfig = await this.port.getDictionaryConfig();
    this.setCache("dictionaryConfig", dbConfig);
    return dbConfig;
  }

  async getTranslationPresets(): Promise<TranslationPresetConfig[]> {
    const cached = this.getCached<TranslationPresetConfig[]>("presets");
    if (cached) return cached;
    const dbPresets = await this.port.getTranslationPresets();
    const result = dbPresets.length > 0 ? dbPresets : FALLBACK_PRESETS;
    this.setCache("presets", result);
    return result;
  }

  async getVideoVocabularyConfig(): Promise<VideoVocabularyConfig> {
    const cached = this.getCached<VideoVocabularyConfig>("videoVocabulary");
    if (cached) return cached;
    const config = await this.port.getVideoVocabularyConfig();
    this.setCache("videoVocabulary", config);
    return config;
  }

  async getTtsConfig(): Promise<TtsConfig> {
    const cached = this.getCached<TtsConfig>("tts");
    if (cached) return cached;
    const config = await this.port.getTtsConfig();
    this.setCache("tts", config);
    return config;
  }

  async getSttConfig(): Promise<SttConfig> {
    const cached = this.getCached<SttConfig>("stt");
    if (cached) return cached;
    const config = await this.port.getSttConfig();
    this.setCache("stt", config);
    return config;
  }

  async getMentorConfig(): Promise<MentorConfig> {
    const cached = this.getCached<MentorConfig>("mentor");
    if (cached) return cached;
    const config = await this.port.getMentorConfig();
    this.setCache("mentor", config);
    return config;
  }

  async getConversationConfig(): Promise<ConversationConfig> {
    const cached = this.getCached<ConversationConfig>("conversation");
    if (cached) return cached;
    const config = await this.port.getConversationConfig();
    this.setCache("conversation", config);
    return config;
  }

  async getQuickLookupConfig(): Promise<QuickLookupConfig> {
    const cached = this.getCached<QuickLookupConfig>("quickLookup");
    if (cached) return cached;
    const config = await this.port.getQuickLookupConfig();
    this.setCache("quickLookup", config);
    return config;
  }

  async getFeatureGroups(): Promise<Readonly<Record<string, string>>> {
    const cached = this.getCached<Readonly<Record<string, string>>>("featureGroups");
    if (cached) return cached;
    const groups = await this.port.getFeatureGroups();
    this.setCache("featureGroups", groups);
    return groups;
  }

  async getPhotoWordsConfig(): Promise<PhotoWordsConfig> {
    const cached = this.getCached<PhotoWordsConfig>("photoWords");
    if (cached) return cached;
    const config = await this.port.getPhotoWordsConfig();
    this.setCache("photoWords", config);
    return config;
  }

  async getPhotoTranslateConfig(): Promise<PhotoTranslateConfig> {
    const cached = this.getCached<PhotoTranslateConfig>("photoTranslate");
    if (cached) return cached;
    const config = await this.port.getPhotoTranslateConfig();
    this.setCache("photoTranslate", config);
    return config;
  }

  async getWordExplainConfig(): Promise<WordExplainConfig> {
    const cached = this.getCached<WordExplainConfig>("wordExplain");
    if (cached) return cached;
    const config = await this.port.getWordExplainConfig();
    this.setCache("wordExplain", config);
    return config;
  }

  async getMemeTalkConfig(): Promise<MemeTalkConfig> {
    const cached = this.getCached<MemeTalkConfig>("memeTalk");
    if (cached) return cached;
    const config = await this.port.getMemeTalkConfig();
    this.setCache("memeTalk", config);
    return config;
  }

  async getMotivationConfig(): Promise<MotivationConfig> {
    const cached = this.getCached<MotivationConfig>("motivation");
    if (cached) return cached;
    const config = await this.port.getMotivationConfig();
    this.setCache("motivation", config);
    return config;
  }
}

export {
  FALLBACK_AI_DEFAULTS,
  FALLBACK_AI_MODELS,
  FALLBACK_DICTIONARY,
  FALLBACK_MENTOR,
  FALLBACK_NOTIFICATIONS,
  FALLBACK_PLAN_LIMITS,
  FALLBACK_PRESETS,
  FALLBACK_SRS,
  FALLBACK_STT,
  FALLBACK_TTS,
};
