import type { AudienceGroup, FeatureGrantInput, GiftPlan, PromoCodeInput } from "@polyglot/admin-contracts";
import { errorText } from "./error-text";

const BASE_URL = import.meta.env.PUBLIC_API_URL || "http://localhost:3001";

class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// Builds before the httpOnly session kept the token in localStorage and in a
// script-readable cookie. Both are wiped so an old copy cannot outlive the move.
function forgetStoredToken(): void {
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem("admin_token");
  }
  if (typeof document !== "undefined") {
    // biome-ignore lint/suspicious/noDocumentCookie: expiring a legacy cookie; the async CookieStore is not available in all target browsers.
    document.cookie = "admin_token=; path=/; Max-Age=0; SameSite=Strict";
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  // The session is the API's httpOnly cookie, which only `include` sends
  // across to the API's subdomain.
  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: "include",
  });

  if (response.status === 401) {
    forgetStoredToken();
    if (typeof window !== "undefined") {
      window.location.href = "/login";
    }
    throw new ApiError(401, "Unauthorized");
  }

  if (!response.ok) {
    const body = await response.text();
    throw new ApiError(response.status, errorText(body, response.statusText));
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

function get<T>(path: string): Promise<T> {
  return request<T>(path, { method: "GET" });
}

function post<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: "POST", body: JSON.stringify(body) });
}

function put<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: "PUT", body: JSON.stringify(body) });
}

function del<T>(path: string): Promise<T> {
  return request<T>(path, { method: "DELETE" });
}

// Auth
export interface LoginResponse {
  token: string;
  admin: { id: string; email: string };
}

export interface AdminInfo {
  id: string;
  email: string;
}

// The panel's own server needs the token too: reports are served there and
// checked against its httpOnly cookie, which only that server can set.
async function openPanelSession(token: string): Promise<void> {
  const response = await fetch("/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  if (!response.ok) {
    throw new ApiError(response.status, "Could not start the admin session");
  }
}

async function closePanelSession(): Promise<void> {
  // Astro's origin check refuses a bodyless DELETE; a JSON type passes it.
  const response = await fetch("/session", { method: "DELETE", headers: { "Content-Type": "application/json" } });
  if (!response.ok) {
    throw new ApiError(response.status, "Could not end the admin session");
  }
}

export const auth = {
  login: async (email: string, password: string): Promise<LoginResponse> => {
    forgetStoredToken();
    const res = await post<LoginResponse>("/api/auth/login", { email, password });
    await openPanelSession(res.token);
    return res;
  },
  me: () => get<AdminInfo>("/api/auth/me"),
  logout: async (): Promise<void> => {
    // Each cookie holds a JWT that stays valid until it expires and only its own
    // server can clear it, so the page leaves only once both are gone — a login
    // screen in front of still-open reports would claim a sign-out that failed.
    const results = await Promise.allSettled([
      request<void>("/api/auth/logout", { method: "POST" }),
      closePanelSession(),
    ]);
    forgetStoredToken();
    const failure = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
    if (failure) {
      throw failure.reason;
    }
    if (typeof window !== "undefined") {
      window.location.href = "/login";
    }
  },
};

// Stats
export interface Stats {
  totalUsers: number;
  activeToday: number;
  translationsToday: number;
  totalTranslations: number;
}

export const stats = {
  get: () => get<Stats>("/api/stats"),
};

export interface AIRequestLatencySummary {
  modelId: string;
  requestCount: number;
  averageDurationMs: number;
  maxDurationMs: number;
  successRate: number;
  averageInputTokens: number;
  averageOutputTokens: number;
}

export const aiLatencyStats = {
  list: () => get<AIRequestLatencySummary[]>("/api/stats/ai-latency"),
};

export interface RequestTimingSegmentSummary {
  date: string;
  requestCount: number;
  avgPreflightMs: number;
  avgDbLookupMs: number;
  avgAiRequestMs: number;
  avgTotalMs: number;
  p95TotalMs: number;
  successRate: number;
}

export interface RequestTimingModelSummary {
  modelId: string;
  requestCount: number;
  avgPreflightMs: number;
  avgDbLookupMs: number;
  avgAiRequestMs: number;
  avgTotalMs: number;
  successRate: number;
}

export interface RequestTimingsResponse {
  byDay: RequestTimingSegmentSummary[];
  byModel: RequestTimingModelSummary[];
}

export const requestTimings = {
  list: (days = 7) => get<RequestTimingsResponse>(`/api/stats/request-timings?days=${days}`),
};

export interface UserRequestCount {
  userId: number;
  username: string | null;
  telegramId: number | null;
  subscriptionPlan: string;
  total: number;
  counts: Record<string, number>;
}

export interface UserRequestCountsResponse {
  days: string[];
  users: UserRequestCount[];
}

export const requestStats = {
  getUserRequestCounts: (days = 30) => get<UserRequestCountsResponse>(`/api/stats/user-request-counts?days=${days}`),
};

/** One (furthest step reached, completed?) bucket of the onboarding funnel (Task 72). */
export interface OnboardingFunnelRow {
  step: number;
  onboarded: boolean;
  count: number;
}

export const onboardingFunnel = {
  list: () => get<OnboardingFunnelRow[]>("/api/stats/onboarding-funnel"),
};

/** A cached onboarding hook card awaiting (or holding) review approval (Task 72). */
export interface OnboardingDemoCard {
  id: number;
  sourceLang: string;
  nativeLang: string;
  headword: string;
  payload: Record<string, unknown>;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
}

export interface OnboardingDemoCardCounts {
  cached: number;
  active: number;
}

export interface OnboardingDemoCardListResponse {
  cards: OnboardingDemoCard[];
  total: number;
  page: number;
  limit: number;
  counts: OnboardingDemoCardCounts;
}

export const onboardingDemoCards = {
  list: (page = 1, limit = 20, isActive: "true" | "false" | "" = "", search = "") => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (isActive) params.set("isActive", isActive);
    if (search) params.set("search", search);
    return get<OnboardingDemoCardListResponse>(`/api/onboarding-demo-cards?${params.toString()}`);
  },
  /**
   * Publish or un-publish a card. Keyed by the natural triple rather than the row
   * id — that is what the bot looks up and what the warm-up script writes.
   */
  setActive: (card: Pick<OnboardingDemoCard, "sourceLang" | "nativeLang" | "headword">, isActive: boolean) =>
    put<{ isActive: boolean }>("/api/onboarding-demo-cards/active", { ...card, isActive }),
};

export interface LanguageDetectionDaySummary {
  date: string;
  warningShown: number;
  confirmed: number;
  cancelled: number;
}

export interface LanguageDetectionOutcomeSummary {
  totalWarnings: number;
  totalConfirmed: number;
  totalCancelled: number;
  confirmRate: number;
}

export interface LanguageDetectionResponse {
  byDay: LanguageDetectionDaySummary[];
  outcome: LanguageDetectionOutcomeSummary;
}

export const languageDetection = {
  list: (days = 7) => get<LanguageDetectionResponse>(`/api/stats/language-detection?days=${days}`),
};

/** One product event's totals over the window — how often it fired, and to how many people. */
export interface ProductEventTotal {
  event: string;
  count: number;
  users: number;
}

/** A product event split by its context: which feature, which plan, which command, which mode. */
export interface ProductEventBreakdownRow {
  event: string;
  context: string;
  count: number;
  users: number;
}

export interface ProductEventDayRow {
  date: string;
  paywallShown: number;
  planSelected: number;
  planConfirmed: number;
}

export interface ProductMetricsResponse {
  /** The window actually served — clamped to `retentionDays`. */
  days: number;
  /** How long these rows live before the retention sweep deletes them. */
  retentionDays: number;
  totals: ProductEventTotal[];
  breakdown: ProductEventBreakdownRow[];
  byDay: ProductEventDayRow[];
}

export const productMetrics = {
  get: (days = 30) => get<ProductMetricsResponse>(`/api/stats/product-metrics?days=${days}`),
};

/** One slice of a feature: `key` is a feature, a day, a channel, a plan, a model or a person. */
export interface FeatureStatsRow {
  key: string;
  uses: number;
  users: number;
  /** Used it on two days or more. */
  returningUsers: number;
  aiCalls: number;
  aiFailed: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  /** Spoken words, which the provider names no price for. */
  unpricedCalls: number;
  avgDurationMs: number | null;
}

/** One feature, or the whole product, from every side. */
export interface FeatureStatsSlices {
  total: FeatureStatsRow;
  /** The same number of days before; null when they were not recorded in full. */
  previous: FeatureStatsRow | null;
  byDay: FeatureStatsRow[];
  byChannel: FeatureStatsRow[];
  byPlan: FeatureStatsRow[];
  byModel: FeatureStatsRow[];
  byPerson: FeatureStatsRow[];
}

export interface FeatureStatsOverview extends FeatureStatsSlices {
  features: FeatureStatsRow[];
}

export interface FeatureStatsQuery {
  days: string;
  channel: string;
  plan: string;
  team: boolean;
}

function featureQuery({ days, channel, plan, team }: FeatureStatsQuery): string {
  return `${new URLSearchParams({ days, ...(channel && { channel }), ...(plan && { plan }), ...(team && { team: "1" }) })}`;
}

export const featureStats = {
  overview: (query: FeatureStatsQuery) => get<FeatureStatsOverview>(`/api/stats/features?${featureQuery(query)}`),
  detail: (feature: string, query: FeatureStatsQuery) =>
    get<FeatureStatsSlices>(`/api/stats/features/${feature}?${featureQuery(query)}`),
};

/** One person and what they spent, feature by feature. */
export interface PersonSpending {
  /** null: what is tied to no account. */
  person: {
    id: number;
    username: string | null;
    telegramId: number | null;
    audienceGroup: AudienceGroup;
    subscriptionPlan: string;
  } | null;
  features: FeatureStatsRow[];
}

/** One counter of a person, as the product itself counts it. */
export interface LimitUse {
  id: string;
  used: number;
  /** null = no limit. */
  limit: number | null;
  /** False: they have no access to it. */
  included: boolean;
  per: "day" | "month" | "lifetime";
}

export const peopleSpending = {
  list: (days: string, team: boolean) =>
    get<PersonSpending[]>(`/api/stats/people?${featureQuery({ days, channel: "", plan: "", team })}`),
  limits: (userId: number) => get<LimitUse[]>(`/api/stats/people/${userId}/limits`),
};

export interface PracticeStepRow {
  /** A game or mode; `bot.<mode>` in the bot. */
  mode: string;
  event: string;
  count: number;
  users: number;
}

export interface PracticeAnswersRow {
  sessionType: string;
  answers: number;
  mistakes: number;
  hard: number;
  users: number;
}

export interface MissedWordRow {
  word: string;
  lang: string | null;
  readyMade: boolean;
  answers: number;
  mistakes: number;
  users: number;
  given: string | null;
}

export interface MistakeKindRow {
  source: string;
  category: string;
  count: number;
  users: number;
}

export interface PracticeStatsResponse {
  days: number;
  steps: PracticeStepRow[];
  answers: PracticeAnswersRow[];
  missedWords: MissedWordRow[];
  mistakeKinds: MistakeKindRow[];
}

export const practiceStats = {
  get: (days = 30) => get<PracticeStatsResponse>(`/api/stats/practice?days=${days}`),
};

export interface DictionaryLookupLog {
  id: number;
  lookupInput: string;
  normalizedInput: string;
  langCode: string;
  matched: boolean;
  matchCount: number;
  matchedWord: string | null;
  matchType: string | null;
  matchedPos: string | null;
  matchedGlosses: string[] | null;
  error: string | null;
  createdAt: string;
}

export interface DictionaryLookupSummary {
  totalLookups: number;
  matchedLookups: number;
  failedLookups: number;
  matchRate: number;
}

export interface DictionaryLookupLogResponse {
  logs: DictionaryLookupLog[];
  total: number;
  page: number;
  limit: number;
  summary: DictionaryLookupSummary;
}

export const dictionaryLookupLogs = {
  list: (page = 1, limit = 50, days = 7) => {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      days: String(days),
    });
    return get<DictionaryLookupLogResponse>(`/api/stats/dictionary-lookups?${params}`);
  },
};

// Plans and limits
export interface PlanLimitConfig {
  name: string;
  label: string;
  translationLimit: number | null;
  creditCost: number;
  videoLimit: number | null;
  mentorDailyLimit: number | null;
  /** Grammar checks per UTC day. null = unlimited, 0 = not in the plan. */
  grammarCheckDailyLimit: number | null;
  dailyCreditCeiling: number | null;
  videoWindow: "none" | "lifetime" | "monthly";
  /** Display price in euro cents (500 = €5/mo); the name predates the switch from USD. null = not for sale. */
  priceUsdCents: number | null;
  isActive: boolean;
  isDefault: boolean;
  /** Model this plan's users are served by. null = use the globally default model. */
  aiModelId: string | null;
  /**
   * Feature keys the plan unlocks (`plan_feature_access`). Omit the field to
   * leave the stored set untouched; the plans form always sends it.
   */
  features?: string[];
}

export const rateLimits = {
  list: () => get<PlanLimitConfig[]>("/api/settings/rate-limits"),
  update: (plan: PlanLimitConfig) => put<PlanLimitConfig>("/api/settings/rate-limits", plan),
  delete: (name: string) =>
    del<{ fallbackPlan: string; reassignedUsers: number }>(`/api/settings/rate-limits/${encodeURIComponent(name)}`),
};

// The full list of features, with who has each
export type FeatureAnswer = { count: number | null; per: "day" | "month" | "lifetime" | null; shared?: true } | null;

export interface FeatureListItem {
  /** null: nothing here can be changed. */
  id: string | null;
  name: string;
  about: string;
  /** Its Russian names: the search looks in them, no page shows them. */
  keywords: string;
  modes: string[];
  /** The cheapest plan that has it, or the role when no plan does. */
  group: { id: string; label: string };
  movable: boolean;
  /** Off: nobody has it, admins included. The group and the plans are what it comes back to. */
  on: boolean;
  switchable: boolean;
  /** Its own number on each plan (null = no limit), when it has one. */
  limits: Record<string, number | null> | null;
  plans: Record<string, FeatureAnswer>;
  parts: FeatureListItem[];
}

export interface FeatureListResponse {
  plans: { name: string; label: string }[];
  roles: { id: string; label: string }[];
  sections: { category: string; name: string; items: FeatureListItem[] }[];
}

export interface FeatureChange {
  on?: boolean;
  group?: string;
  limits?: Record<string, number | null>;
}

export const featureList = {
  get: () => get<FeatureListResponse>("/api/settings/feature-catalog"),
  change: (id: string, change: FeatureChange) =>
    put<FeatureListResponse>(`/api/settings/feature-catalog/${encodeURIComponent(id)}`, change),
};

// AI Models
export interface AIModel {
  id: string;
  name: string;
  provider: string;
  maxTokens: number;
  costPer1kInput: number;
  costPer1kOutput: number;
  isEnabled: boolean;
  isDefault?: boolean;
  /** Model the bot fails over to when the main model fails. At most one. */
  isFallback?: boolean;
}

export type OpenRouterModel = Omit<AIModel, "isDefault" | "isFallback" | "isEnabled"> & {
  purpose: string;
};

function modelPath(id: string): string {
  return encodeURIComponent(id);
}

export const aiModels = {
  list: () => get<AIModel[]>("/api/settings/ai-models"),
  listOpenRouter: () => get<OpenRouterModel[]>("/api/settings/ai-models/openrouter"),
  create: (model: Omit<AIModel, "isDefault" | "isFallback">) => post<AIModel>("/api/settings/ai-models", model),
  setFallback: (modelId: string | null) => put<void>("/api/settings/ai-models/fallback", { modelId }),
  update: (id: string, model: Partial<AIModel>) => put<AIModel>(`/api/settings/ai-models/${modelPath(id)}`, model),
  delete: (id: string) => del<void>(`/api/settings/ai-models/${modelPath(id)}`),
  setDefault: (id: string) => put<void>(`/api/settings/ai-models/${modelPath(id)}/set-default`, {}),
};

export type OpenRouterKeyStatus = "active" | "expiring_soon" | "expired" | "unknown" | "not_configured";

export interface OpenRouterKeyInfo {
  configured: boolean;
  label: string | null;
  expiresAt: string | null;
  status: OpenRouterKeyStatus;
  daysRemaining: number | null;
}

export const openRouter = {
  key: () => get<OpenRouterKeyInfo>("/api/settings/openrouter/key"),
};

// Settings
export interface AIDefaults {
  maxTokens: number;
  temperature: number;
  frequencyPenalty: number;
  maxRetries: number;
  requestTimeoutMs: number;
}

export interface NotificationSettings {
  defaultTime: string;
  defaultType: string;
  inactivityDays: number;
  notificationTimesLimit?: number;
}

export interface SRSSettings {
  minEaseFactor: number;
  defaultEaseFactor: number;
}

export interface DictionarySettings {
  [key: string]: string | number | boolean;
}

export interface VideoVocabularySettings {
  monthlyLimit: number;
  minPhrases: number;
  maxPhrases: number;
  extractionModelId: string;
}

export interface TtsSettings {
  enabled: boolean;
  modelId: string;
  voice: string;
  maxChars: number;
}

/** One OpenRouter speech model, as offered in the TTS model picker. */
export interface TtsModelOption {
  id: string;
  name: string;
  voices: string[];
  pricePerMillionChars: number;
  /** The voice to take with the model the product ships with; null for every other model. */
  recommendedVoice: string | null;
}

/** Outcome of synthesizing one probe word with a candidate model/voice. */
export interface TtsProbeResult {
  ok: boolean;
  durationMs: number;
  status: number;
  bytes?: number;
  contentType?: string;
  error?: string;
}

export interface SttSettings {
  enabled: boolean;
  modelId: string;
  maxDurationSec: number;
}

/** One OpenRouter transcription model, as offered in the STT model picker. */
export interface SttModelOption {
  id: string;
  name: string;
  pricing: { prompt: string };
}

export interface MentorSettings {
  /** Empty string = follow the regular default-model chain (never "disabled"). */
  modelId: string;
  maxTokens: number;
}

/** One OpenRouter chat model, as offered in the mentor model picker. */
export interface MentorModelOption {
  id: string;
  name: string;
  /** USD per token, raw from OpenRouter — format per 1M in the UI. */
  pricing: { prompt: string; completion: string };
}

/** The motivation kill switch plus the goal ladder's thresholds. Recording is what the calibration window needs. */
export interface MotivationSettings {
  recordingEnabled: boolean;
  enabled: boolean;
  praiseEnabled: boolean;
  recoveryEnabled: boolean;
  progressGoalsEnabled: boolean;
  progressDayTaskReviews: number;
  progressRhythmDays: number;
}

export const settings = {
  aiDefaults: {
    get: () => get<AIDefaults>("/api/settings/ai-defaults"),
    update: (s: AIDefaults) => put<AIDefaults>("/api/settings/ai-defaults", s),
  },
  notifications: {
    get: () => get<NotificationSettings>("/api/settings/notifications"),
    update: (s: NotificationSettings) => put<NotificationSettings>("/api/settings/notifications", s),
  },
  srs: {
    get: () => get<SRSSettings>("/api/settings/srs"),
    update: (s: SRSSettings) => put<SRSSettings>("/api/settings/srs", s),
  },
  dictionary: {
    get: () => get<DictionarySettings>("/api/settings/dictionary"),
    update: (s: DictionarySettings) => put<DictionarySettings>("/api/settings/dictionary", s),
  },
  videoVocabulary: {
    get: () => get<VideoVocabularySettings>("/api/settings/video-vocabulary"),
    update: (s: VideoVocabularySettings) => put<VideoVocabularySettings>("/api/settings/video-vocabulary", s),
  },
  tts: {
    get: () => get<TtsSettings>("/api/settings/tts"),
    update: (s: TtsSettings) => put<TtsSettings>("/api/settings/tts", s),
    models: () => get<TtsModelOption[]>("/api/settings/tts/models"),
    probe: (modelId: string, voice: string) => post<TtsProbeResult>("/api/settings/tts/probe", { modelId, voice }),
  },
  stt: {
    get: () => get<SttSettings>("/api/settings/stt"),
    update: (s: SttSettings) => put<SttSettings>("/api/settings/stt", s),
    models: () => get<SttModelOption[]>("/api/settings/stt/models"),
  },
  mentor: {
    get: () => get<MentorSettings>("/api/settings/mentor"),
    update: (s: MentorSettings) => put<MentorSettings>("/api/settings/mentor", s),
    models: () => get<MentorModelOption[]>("/api/settings/mentor/models"),
  },
  motivation: {
    get: () => get<MotivationSettings>("/api/settings/motivation"),
    update: (s: MotivationSettings) => put<MotivationSettings>("/api/settings/motivation", s),
  },
};

// Presets
export interface Preset {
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

export const presets = {
  list: () => get<Preset[]>("/api/settings/presets"),
  create: (preset: Omit<Preset, "id">) => post<Preset>("/api/settings/presets", preset),
  update: (id: string, preset: Partial<Preset>) => put<Preset>(`/api/settings/presets/${id}`, preset),
  delete: (id: string) => del<void>(`/api/settings/presets/${id}`),
};

// Word-picker presets — curated angles offered in the bot's main menu
export interface WordPickerPreset {
  id: number;
  slug: string;
  emoji: string;
  title: string;
  titleI18n: Record<string, string>;
  prompt: string;
  learningLangs: string[];
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type WordPickerPresetInput = Omit<WordPickerPreset, "id" | "createdAt" | "updatedAt">;

export const wordPickerPresets = {
  list: () => get<WordPickerPreset[]>("/api/settings/word-picker-presets"),
  create: (preset: WordPickerPresetInput) => post<WordPickerPreset>("/api/settings/word-picker-presets", preset),
  update: (id: number, preset: Partial<WordPickerPresetInput>) =>
    put<WordPickerPreset>(`/api/settings/word-picker-presets/${id}`, preset),
  delete: (id: number) => del<void>(`/api/settings/word-picker-presets/${id}`),
};

// Users
export interface User {
  id: number;
  telegramId: number | null;
  username: string | null;
  audienceGroup: AudienceGroup;
  subscriptionPlan: string;
  isActive: boolean;
  createdAt: string;
  interfaceLang: string | null;
  nativeLang: string | null;
  learningLangs: string[] | null;
  /** Opened personally and still open. */
  grants: FeatureGrant[];
}

export interface UsersResponse {
  users: User[];
  total: number;
}

/** How much of a feature is given, by feature key. */
export type GrantLimits = Partial<Record<string, { count: number; window: "day" }>>;

export interface PromoCode {
  code: string;
  features: string[];
  limits: GrantLimits | null;
  /** A whole plan instead of features. */
  plan: GiftPlan | null;
  days: number | null;
  maxActivations: number | null;
  activations: number;
  validUntil: string | null;
  isActive: boolean;
  /** Access ended two weeks ago or earlier: the people `stillStudying` is about. */
  endedLongAgo: number;
  stillStudying: number;
  bought: number;
  links: { web: string | null; bot: string };
}

export const promoCodes = {
  list: () => get<PromoCode[]>("/api/promo-codes"),
  create: (input: PromoCodeInput) => post<PromoCode>("/api/promo-codes", input),
  setActive: (code: string, isActive: boolean) =>
    put<void>(`/api/promo-codes/${encodeURIComponent(code)}/active`, { isActive }),
};

export interface StudyExerciseRow {
  ref: string;
  hash: string;
  text: string;
  answer: string;
  hidden: boolean;
}
export interface StudyTopic {
  id: string;
  lang: string;
  hash: string;
  title: string;
  state: "checked" | "native-read" | "hidden";
  exercises: StudyExerciseRow[];
}

export const studyContent = {
  list: () => get<StudyTopic[]>("/api/study-content"),
  setHidden: ({ ref, hash }: { ref: string; hash: string }, hidden: boolean) =>
    put<void>("/api/study-content/hidden", { ref, hash, hidden }),
};

export interface FeatureGrant {
  id: number;
  features: string[];
  limits: GrantLimits | null;
  plan: GiftPlan | null;
  promoCode: string | null;
  expiresAt: string | null;
}

export const featureGrants = {
  list: (userId: number) => get<FeatureGrant[]>(`/api/users/${userId}/grants`),
  create: (userId: number, input: FeatureGrantInput) => post<FeatureGrant>(`/api/users/${userId}/grants`, input),
  prolong: (userId: number, grantId: number, days: number) =>
    put<FeatureGrant>(`/api/users/${userId}/grants/${grantId}`, { days }),
  end: (userId: number, grantId: number) => del<void>(`/api/users/${userId}/grants/${grantId}`),
};

export const users = {
  list: (page = 1, limit = 20, search = "", audienceGroup: AudienceGroup | "" = "") => {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      ...(search ? { search } : {}),
      ...(audienceGroup ? { audienceGroup } : {}),
    });
    return get<UsersResponse>(`/api/users?${params}`);
  },
  changePlan: (id: number, plan: string) => put<void>(`/api/users/${id}/plan`, { plan }),
  changeAudienceGroup: (id: number, audienceGroup: AudienceGroup) =>
    put<void>(`/api/users/${id}/audience-group`, { audienceGroup }),
};

export type NotificationDeliveryKind =
  | "word_card"
  | "re_engagement"
  | "dictionary_empty"
  | "activation_nudge"
  | "trial"
  | "feature_grant"
  | "release_announcement"
  | "expression"
  | "friend_word"
  | "study_call";

export interface NotificationDelivery {
  id: number;
  userId: number;
  kind: NotificationDeliveryKind;
  text: string;
  /** `HTML` when `text` carries Telegram markup; null for plain text. */
  parseMode: string | null;
  meta: Record<string, string | number | null> | null;
  sentAt: string;
  /** When the first button on this message was tapped; null while nobody has. */
  openedAt: string | null;
  interactionCount: number;
  user: {
    id: number;
    telegramId: number | null;
    username: string | null;
  };
}

export interface NotificationDeliveriesResponse {
  deliveries: NotificationDelivery[];
  total: number;
  page: number;
  limit: number;
}

export const notificationDeliveries = {
  list: (
    page = 1,
    limit = 20,
    filters: { userId?: number; kind?: NotificationDeliveryKind | ""; search?: string } = {},
  ) => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (filters.userId !== undefined) params.set("userId", String(filters.userId));
    if (filters.kind) params.set("kind", filters.kind);
    if (filters.search) params.set("search", filters.search);
    return get<NotificationDeliveriesResponse>(`/api/notification-deliveries?${params}`);
  },
};

export interface ReleaseNoteItem {
  id: string;
  /** Language code → the text a reader of that language gets. `en` is always present. */
  texts: Record<string, string>;
}

export type ReleaseNoteJobStatus = "pending" | "sending" | "sent" | "failed";

export interface ReleaseNoteJob {
  id: number;
  status: ReleaseNoteJobStatus;
  notes: ReleaseNoteItem[];
  audienceGroups: string[];
  result: Record<string, string | number> | null;
  createdBy: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface ReleaseNotesResponse {
  notes: ReleaseNoteItem[];
  /** Languages the queue is required to carry, English first. */
  languages: string[];
  jobs: ReleaseNoteJob[];
}

export const releaseNotes = {
  list: () => get<ReleaseNotesResponse>("/api/release-notes"),
  /** Queues the send; the bot picks it up at its next database wake-up, which can be hours away. */
  send: (notes: ReleaseNoteItem[]) => post<{ jobId: number }>("/api/release-notes/send", { notes }),
};

export type IssueType = "bug" | "suggestion" | "other";
export type IssueStatus = "open" | "in_progress" | "resolved" | "rejected";

export interface ReportedIssue {
  id: number;
  userId: number;
  type: IssueType;
  /** The product area the reporter picked on the web; null for bot reports. */
  area: string | null;
  description: string;
  status: IssueStatus;
  createdAt: string;
  updatedAt: string;
  hasScreenshot: boolean;
  user: {
    id: number;
    telegramId: number | null;
    username: string | null;
  };
}

export interface ReportedIssuesResponse {
  issues: ReportedIssue[];
  total: number;
  page: number;
  limit: number;
}

export const reportedIssues = {
  list: (page = 1, limit = 20, status: IssueStatus | "" = "", search = "") => {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      ...(status ? { status } : {}),
      ...(search ? { search } : {}),
    });
    return get<ReportedIssuesResponse>(`/api/reported-issues?${params}`);
  },
  updateStatus: (id: number, status: IssueStatus) =>
    put<ReportedIssue>(`/api/reported-issues/${id}/status`, { status }),
  // Fetched, not linked from <img>: the session cookie reaches the API's subdomain only with `include`.
  screenshot: async (id: number): Promise<Blob> => {
    const response = await fetch(`${BASE_URL}/api/reported-issues/${id}/screenshot`, { credentials: "include" });
    if (!response.ok) throw new ApiError(response.status, response.statusText);
    return response.blob();
  },
};

export { ApiError };

export interface TestAccountOwner {
  id: number;
  username: string | null;
  hasTelegram: boolean;
}

export interface TestAccount {
  id: number;
  plan: string;
  onboarded: boolean;
  createdAt: string;
  owner: TestAccountOwner;
  link: { url: string; expiresAt: string } | null;
}

export interface TestAccountsOverview {
  owners: TestAccountOwner[];
  plans: { name: string; label: string }[];
  items: TestAccount[];
}

export const testAccounts = {
  list: () => get<TestAccountsOverview>("/api/test-accounts"),
  /** Without a plan: a newcomer, who gets the trial week. */
  create: (ownerId: number, plan?: string) => post<TestAccountsOverview>("/api/test-accounts", { ownerId, plan }),
  newLink: (id: number) => post<TestAccountsOverview>(`/api/test-accounts/${id}/link`, {}),
  remove: (id: number) => del<TestAccountsOverview>(`/api/test-accounts/${id}`),
  removeAll: () => del<TestAccountsOverview>("/api/test-accounts"),
};
