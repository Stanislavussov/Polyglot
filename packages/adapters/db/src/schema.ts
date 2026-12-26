import type {
  ConversationKind,
  ConversationReview,
  ConversationRole,
  ConversationStatus,
  DemoWordContent,
  EncyclopediaArticle,
  FeatureChannel,
  FoundVideo,
  FriendshipStatus,
  GrammarTexts,
  GrammarTopic,
  IssueArea,
  LessonSource,
  MistakeSource,
  MomentumEventKind,
  Monster,
  PathAdvice,
  PathDeed,
  PathMonth,
  PlacementLevel,
  ProductEvent,
  ProductFeature,
  RewardId,
  ScreenshotMime,
  SrsRating,
  StoredLookupSection,
  StudyMarkKind,
  TranslateOutput,
  WordMeaning,
  WordToShare,
} from "@polyglot/core";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import type { SourceUsage, VocabTranslationDetails, VocabularySource } from "./repositories/vocabulary.repository.js";

// ─────────────────────────────────────────────
// Languages — single source of truth for all language metadata
// ─────────────────────────────────────────────
export const languages = pgTable(
  "languages",
  {
    id: serial("id").primaryKey(),
    /** ISO 639-1 code: "en", "ru", "cs" */
    code: text("code").notNull().unique(),
    /** English name: "English", "Russian", "Czech" */
    name: text("name").notNull(),
    /** Native/autonym name: "English", "Русский", "Čeština" */
    nativeName: text("native_name"),
    /** Emoji flag: "🇬🇧", "🇷🇺", "🇨🇿" */
    flag: text("flag"),
    /** Available in bot UI as interface/learning language */
    isSupported: boolean("is_supported").default(false).notNull(),
    /** Localized names: {"ru": "Английский", "cs": "Angličtina"} */
    localizedNames: jsonb("localized_names").$type<Record<string, string>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (t) => [uniqueIndex("languages_code_idx").on(t.code)],
);

// ─────────────────────────────────────────────
// Word context — offline dictionary data
// Imported from kaikki.org JSONL extracts
// ─────────────────────────────────────────────
export const wordContext = pgTable(
  "word_context",
  {
    id: serial("id").primaryKey(),
    word: text("word").notNull(),
    languageId: integer("language_id")
      .references(() => languages.id)
      .notNull(),
    pos: text("pos").notNull(),
    forms: text("forms").array().default([]),
    formTags: text("form_tags").array().default([]),
    glosses: text("glosses").array().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (t) => [
    index("word_context_word_lang_idx").on(t.word, t.languageId),
    index("word_context_lang_idx").on(t.languageId),
    // Hot preflight path (Fable T17): case-insensitive exact lookup done via
    // `lower(word) = lower($1)` instead of ILIKE (which can't use a btree),
    // backed by this functional index — turns a seq scan on every translation
    // into an index lookup.
    index("word_context_lower_word_idx").on(sql`lower(${t.word})`),
    // GIN index for `arrayContains(forms, [word])` — the known-form lookup on
    // the same hot path; a plain btree cannot serve array containment.
    index("word_context_forms_gin_idx").using("gin", t.forms),
  ],
);

// ─────────────────────────────────────────────
// Dictionary lookup logs — audit trail for word_context lookups
// ─────────────────────────────────────────────
export const dictionaryLookupLogs = pgTable(
  "dictionary_lookup_logs",
  {
    id: serial("id").primaryKey(),
    lookupInput: text("lookup_input").notNull(),
    normalizedInput: text("normalized_input").notNull(),
    langCode: text("lang_code").notNull(),
    matched: boolean("matched").notNull(),
    matchCount: integer("match_count").default(0).notNull(),
    matchedWord: text("matched_word"),
    matchType: text("match_type"),
    matchedPos: text("matched_pos"),
    matchedGlosses: text("matched_glosses").array().default([]),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("dictionary_lookup_logs_created_at_idx").on(t.createdAt),
    index("dictionary_lookup_logs_lang_created_idx").on(t.langCode, t.createdAt),
    index("dictionary_lookup_logs_matched_created_idx").on(t.matched, t.createdAt),
  ],
);

export type DictionaryLookupLog = typeof dictionaryLookupLogs.$inferSelect;

// ─────────────────────────────────────────────
// User identification — who the user is
// ─────────────────────────────────────────────
export const audienceGroupEnum = pgEnum("audience_group", ["admin", "tester", "product"]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  // Null for an account that signed up on the web with another method (Google)
  // until it links Telegram; the bot delivers only to rows that have one.
  telegramId: bigint("telegram_id", { mode: "number" }).unique(),
  username: text("username"),
  audienceGroup: audienceGroupEnum("audience_group").default("product").notNull(),
  subscriptionPlan: text("subscription_plan").default("free").notNull(),
  onboardingStep: integer("onboarding_step").default(0).notNull(),
  onboarded: boolean("onboarded").default(false).notNull(),
  /**
   * When onboarding was completed (Task 72, slice 8). Nullable on purpose: rows
   * that finished onboarding before this column existed carry NULL and are
   * never backfilled, because there is no way to reconstruct the instant. Every
   * "since onboarding" query must therefore treat NULL as *not eligible* — a
   * months-old account has no D+1 window left, and nudging it would be spam.
   */
  onboardedAt: timestamp("onboarded_at", { withTimezone: true }),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type AudienceGroup = (typeof audienceGroupEnum.enumValues)[number];

// ─────────────────────────────────────────────
// Channel identities (multichannel foundation, Fable T24/A1)
// Maps the neutral domain `userId` to a per-channel external id. The domain
// operates on `userId`; each delivery channel (telegram, …) resolves its own
// `externalId` here instead of the domain depending on `users.telegram_id`.
// ─────────────────────────────────────────────
export const identities = pgTable(
  "identities",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    channel: text("channel").notNull(),
    externalId: text("external_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("identities_channel_external_id_idx").on(t.channel, t.externalId),
    index("identities_user_id_idx").on(t.userId),
  ],
);

/** Throwaway learners an admin made on the site to test with. Deleting the user deletes everything of theirs. */
export const testAccounts = pgTable(
  "test_accounts",
  {
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .primaryKey(),
    ownerId: integer("owner_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    // Kept readable, unlike a password: the bot and the admin panel both show it, and it opens only an empty account.
    linkToken: varchar("link_token", { length: 43 }).unique(),
    linkExpiresAt: timestamp("link_expires_at", { withTimezone: true }),
    /** The bot has yet to write the link to the owner. */
    linkUntold: boolean("link_untold").default(false).notNull(),
  },
  (t) => [index("test_accounts_owner_idx").on(t.ownerId)],
);

/** Sign-ins to the site confirmed in the bot, kept for the minutes until the waiting page collects them. */
export const webLoginApprovals = pgTable("web_login_approvals", {
  challenge: varchar("challenge", { length: 43 }).primaryKey(),
  userId: integer("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

/** The public halves of learners' passkeys, one per device. The account is found by `credential_id`. */
export const passkeys = pgTable(
  "passkeys",
  {
    credentialId: text("credential_id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    publicKey: text("public_key").notNull(),
    // Unsigned 32-bit in WebAuthn, which does not fit Postgres's integer.
    counter: bigint("counter", { mode: "number" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("passkeys_user_id_idx").on(t.userId)],
);

/** Passkey requests waiting for the browser's answer, each good for one answer within minutes. */
export const passkeyChallenges = pgTable("passkey_challenges", {
  challenge: text("challenge").primaryKey(),
  /** Set when a passkey is being made. */
  handle: text("handle"),
  /** Set when a signed-in learner is adding one. */
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

// ─────────────────────────────────────────────
// User language settings (1-to-1 with users)
// ─────────────────────────────────────────────
export const userLanguageSettings = pgTable("user_language_settings", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .unique()
    .notNull(),
  interfaceLang: text("interface_lang").notNull(),
  nativeLang: text("native_lang").notNull(),
  learningLangs: text("learning_langs").array().notNull().default([]),
  timezone: text("timezone").default("UTC").notNull(),
  /** The limit day that was running when the timezone last changed: a move must not give daily limits back early. */
  limitDayStart: timestamp("limit_day_start", { withTimezone: true }),
  limitDayEnd: timestamp("limit_day_end", { withTimezone: true }),
  /** Current bot mode. Accepted values are `USER_MODES` in `user-modes.ts` — the column is plain text, so that list is the only guard. */
  activeMode: text("active_mode").default("translate").notNull(),
  /** Whether the learner studies by the Path; null until they choose. */
  learnsByPath: boolean("learns_by_path"),
  /** What the learner wants to get better at: ids of `LEARNING_TOPICS` in core, or their own words. */
  learningTopics: text("learning_topics").array().default([]).notNull(),
  /** Last explicitly selected source language code (nullable = auto-detect / never selected).
   *  Survives bot restarts; session is the primary source during a session. */
  lastSourceLang: text("last_source_lang"),
  /**
   * Whether daily word notifications are enabled.
   *
   * Defaults to **on**: the toggle lives three taps deep in Settings and
   * onboarding never offers it, so an opt-in default meant almost nobody ever
   * had notifications at all — six of the nine users on the production database
   * had never received a single one. Leaving is one tap; discovering a feature
   * you were never shown is not.
   */
  notificationEnabled: boolean("notification_enabled").default(true).notNull(),
  /**
   * Preferred notification times in user's local time ("HH:MM" each). Up to 12.
   *
   * **Empty = the user has never picked a time**, not "do not send". The default
   * is empty precisely so that state stays representable — a non-empty default
   * would make "never opened settings" indistinguishable from "deliberately
   * picked this hour". What empty resolves to at send time is the product
   * default (`getUsersForWindow`), and the moment the user does pick, the list
   * becomes their own.
   */
  notificationTimes: text("notification_times").array().notNull().default([]),
  /** Notification word source: 'suggested' (AI) | 'srs' (dictionary review) | 'contextual' (AI + user context) */
  notificationType: text("notification_type")
    .$type<"suggested" | "srs" | "contextual" | "expressions">()
    .default("srs")
    .notNull(),
  /** User-provided context for AI-generated contextual notifications (e.g., "preparing for job interview") */
  notificationContext: text("notification_context"),
  /** Cards one scheduled notification carries (1/3/5/10); above 1 the notification opens a review deck. */
  notificationBatchSize: integer("notification_batch_size").default(1).notNull(),
  /**
   * Where scheduled notifications go: the Telegram chat or the installed web app.
   * 'web' is only ever set while a push subscription exists; delivery drops back
   * to 'bot' the moment the last one is gone, so a user is never left unreachable.
   */
  notificationChannel: varchar("notification_channel", { length: 8 }).$type<"bot" | "web">().default("bot").notNull(),
  /** Last bot interaction timestamp — used for 14-day inactivity pause */
  lastInteractionAt: timestamp("last_interaction_at", { withTimezone: true }),
  /**
   * When the last re-engagement ping went out, or NULL when the current lapse
   * episode has produced none. Cleared on any interaction, so the pair below
   * always describes the *current* episode rather than the user's whole history.
   */
  lastReengagementAt: timestamp("last_reengagement_at", { withTimezone: true }),
  /** Re-engagement pings sent in the current lapse episode; reset to 0 on return. */
  reengagementCount: integer("reengagement_count").default(0).notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─────────────────────────────────────────────
// Vocabulary entries — normalized word/phrase per user
// (replaces monolithic words.content JSONB)
// ─────────────────────────────────────────────
export const vocabularyEntries = pgTable(
  "vocabulary_entries",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    original: text("original").notNull(),
    sourceLangId: integer("source_lang_id")
      .references(() => languages.id)
      .notNull(),
    inputType: text("input_type").$type<"word" | "phrase" | "sentence">().default("word").notNull(),
    emoji: text("emoji"),
    nativeMeaning: text("native_meaning"),
    sourceUsage: jsonb("source_usage").$type<SourceUsage>(),
    source: jsonb("source").$type<VocabularySource>(),
    /** The word's origin, kept once a learner asked for it so it is never paid for twice. */
    etymology: text("etymology"),
    /**
     * Task 70 — set when the source headword was not recognized as a real word
     * but translated anyway on the user's "translate as written" override.
     * Unverified entries are excluded from daily notifications and SRS picks.
     */
    unverified: boolean("unverified").default(false).notNull(),
    /** Notification feedback grade ('hard' | 'normal' | 'easy'); null = unrated, weighted as normal. */
    difficulty: text("difficulty").$type<"hard" | "normal" | "easy">(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("ve_user_id_idx").on(t.userId),
    uniqueIndex("ve_user_original_sourcelang_idx").on(t.userId, t.original, t.sourceLangId),
  ],
);

// ─────────────────────────────────────────────
// Vocabulary dictionaries — user-owned collections of saved entries
// ─────────────────────────────────────────────
export const vocabularyDictionaries = pgTable(
  "vocabulary_dictionaries",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    name: text("name").notNull(),
    // An emoji the learner picks for the list; null shows the plain name.
    icon: text("icon"),
    isDefault: boolean("is_default").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("vd_user_id_idx").on(t.userId), uniqueIndex("vd_user_name_idx").on(t.userId, t.name)],
);

export const vocabularyDictionaryEntries = pgTable(
  "vocabulary_dictionary_entries",
  {
    dictionaryId: integer("dictionary_id")
      .references(() => vocabularyDictionaries.id, { onDelete: "cascade" })
      .notNull(),
    entryId: integer("entry_id")
      .references(() => vocabularyEntries.id, { onDelete: "cascade" })
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.dictionaryId, t.entryId] }), index("vde_entry_id_idx").on(t.entryId)],
);

// ─────────────────────────────────────────────
// Vocabulary translations — one row per target language per entry
// ─────────────────────────────────────────────
export const vocabularyTranslations = pgTable(
  "vocabulary_translations",
  {
    id: serial("id").primaryKey(),
    entryId: integer("entry_id")
      .references(() => vocabularyEntries.id, { onDelete: "cascade" })
      .notNull(),
    targetLangId: integer("target_lang_id")
      .references(() => languages.id)
      .notNull(),
    text: text("text").notNull(),
    expressionType: text("expression_type"),
    equivalentNote: text("equivalent_note"),
    usageNote: text("usage_note"),
    connotationWarning: text("connotation_warning"),
    details: jsonb("details").$type<VocabTranslationDetails>(),
    /** SM-2 ease factor. Default 2.5 follows the standard initial value. */
    srsEaseFactor: real("srs_ease_factor").default(2.5).notNull(),
    /** Current SM-2 interval in days. 0 means the card has not been reviewed yet. */
    srsInterval: integer("srs_interval").default(0).notNull(),
    /** Next scheduled review date. NULL means unscheduled legacy row and is treated as due. */
    srsDueDate: timestamp("srs_due_date", { withTimezone: true }),
    /** Number of SRS reviews completed for this translation row. */
    srsReviewCount: integer("srs_review_count").default(0).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("vt_entry_id_idx").on(t.entryId),
    index("vt_target_lang_idx").on(t.targetLangId),
    index("vt_srs_due_idx").on(t.srsDueDate),
    uniqueIndex("vt_entry_lang_idx").on(t.entryId, t.targetLangId),
  ],
);

// ─────────────────────────────────────────────
// Word review log — every answered word of every game and mode: the analysis of words and mistakes.
// Never pruned: a learner's mistakes are compared over months.
// ─────────────────────────────────────────────
export const wordReviewLog = pgTable(
  "word_review_log",
  {
    id: serial("id").primaryKey(),
    /** Null for a ready-made word that is not in the dictionary: then `starter_id` names it. */
    entryId: integer("entry_id").references(() => vocabularyEntries.id, { onDelete: "cascade" }),
    /** `StarterWord.id`, with `lang` the language it was asked in. */
    starterId: varchar("starter_id", { length: 60 }),
    lang: varchar("lang", { length: 8 }),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    /** Where it was answered: 'flashcard' (bot cards) | 'web' (web cards) | 'snake' | 'feed' | 'explain' */
    sessionType: text("session_type").notNull(),
    /** 'again' is a mistake. Null in rows older than this column, and for a description that is no grade. */
    rating: varchar("rating", { length: 8 }).$type<SrsRating>(),
    /** Wrong tries before the answer. */
    misses: integer("misses").notNull().default(0),
    /** What was answered instead of the word. */
    given: text("given"),
    /** The client's own id of the answer: sent again after a lost reply, it is written once. */
    answerId: uuid("answer_id"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("word_review_log_entry_idx").on(t.entryId),
    index("word_review_log_user_date_idx").on(t.userId, t.reviewedAt),
    uniqueIndex("word_review_log_answer_idx").on(t.userId, t.answerId),
  ],
);

// ─────────────────────────────────────────────
// Translation request log — rate limiting & history
// ─────────────────────────────────────────────
export const translationRequests = pgTable(
  "translation_requests",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    original: text("original").notNull(),
    sourceLangId: integer("source_lang_id").references(() => languages.id),
    creditCost: integer("credit_cost").default(1).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("translation_requests_user_idx").on(t.userId),
    index("translation_requests_user_date_idx").on(t.userId, t.createdAt),
  ],
);

// ─────────────────────────────────────────────
// Junction table: translation request → target languages
// Each request can have multiple target languages with FK integrity
// ─────────────────────────────────────────────
export const translationRequestTargetLangs = pgTable(
  "translation_request_target_langs",
  {
    id: serial("id").primaryKey(),
    requestId: integer("request_id")
      .references(() => translationRequests.id, { onDelete: "cascade" })
      .notNull(),
    languageId: integer("language_id")
      .references(() => languages.id)
      .notNull(),
  },
  (t) => [
    index("tr_target_langs_request_idx").on(t.requestId),
    uniqueIndex("tr_target_langs_unique_idx").on(t.requestId, t.languageId),
  ],
);

// ─────────────────────────────────────────────
// User daily request counts — compact per-user/per-day aggregate (Fable T25/E5)
// Pre-aggregated counter so analytics/count readers never GROUP BY over the
// unboundedly-growing translation_requests ledger. Upserted whenever a request
// is logged; retention-pruned like the other telemetry tables.
// ─────────────────────────────────────────────
export const userDailyRequestCounts = pgTable(
  "user_daily_request_counts",
  {
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    /** Calendar day in UTC ("YYYY-MM-DD"). */
    day: date("day", { mode: "string" }).notNull(),
    /** Number of translation/AI requests logged for this user on this day. */
    requestCount: integer("request_count").default(0).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] }), index("udrc_day_idx").on(t.day)],
);

export type UserDailyRequestCount = typeof userDailyRequestCounts.$inferSelect;

// ─────────────────────────────────────────────
// Topic translation cache — shared across users
// Caches AI translations for topic dataset words
// per (topicId, original, sourceLang, targetLang)
// ─────────────────────────────────────────────
export const topicTranslationCache = pgTable(
  "topic_translation_cache",
  {
    id: serial("id").primaryKey(),
    topicId: text("topic_id").notNull(),
    original: text("original").notNull(),
    sourceLang: text("source_lang").notNull(),
    targetLang: text("target_lang").notNull(),
    content: jsonb("content").notNull(),
    isValid: boolean("is_valid").default(true).notNull(),
    invalidReason: text("invalid_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("topic_cache_unique_idx").on(t.topicId, t.original, t.sourceLang, t.targetLang),
    index("topic_cache_lookup_idx").on(t.topicId, t.sourceLang, t.targetLang),
  ],
);

// ─────────────────────────────────────────────
// Onboarding demo cards — pre-rendered "hook" cards (Task 72)
// The headword list is the code-side source of truth
// (packages/core/src/modules/onboarding/hook-words.ts); this table caches the
// rendered card per (sourceLang, nativeLang, headword) so the onboarding demo
// costs no AI call on the tap path.
// ─────────────────────────────────────────────
export const onboardingDemoCards = pgTable(
  "onboarding_demo_cards",
  {
    id: serial("id").primaryKey(),
    /** Learning language the headword belongs to (ISO 639-1) */
    sourceLang: text("source_lang").notNull(),
    /** Native language the card was rendered for (ISO 639-1) */
    nativeLang: text("native_lang").notNull(),
    headword: text("headword").notNull(),
    /** Serialized TranslateOutput — the exact payload renderTranslation consumes */
    payload: jsonb("payload").$type<TranslateOutput>().notNull(),
    /** Ordering within the hook keyboard */
    sortOrder: integer("sort_order").default(0).notNull(),
    /** Reviewed and safe to show. Unreviewed cards are never served. */
    isActive: boolean("is_active").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("onboarding_demo_cards_key_idx").on(t.sourceLang, t.nativeLang, t.headword)],
);

export type OnboardingDemoCard = typeof onboardingDemoCards.$inferSelect;
export type NewOnboardingDemoCard = typeof onboardingDemoCards.$inferInsert;

// The web onboarding's demo words, each with its whole card in every language we support, filled by a migration. Apart
// from `onboarding_demo_cards`: the bot serves those for one native language, picked and reviewed on their own.
export const onboardingDemoWords = pgTable(
  "onboarding_demo_words",
  {
    sourceLang: text("source_lang").notNull(),
    /** Order within the language, from 1. */
    position: integer("position").notNull(),
    headword: text("headword").notNull(),
    emoji: text("emoji").notNull(),
    inputType: text("input_type").$type<"word" | "phrase">().notNull(),
    content: jsonb("content").$type<DemoWordContent>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.sourceLang, t.headword] })],
);

// Replaced by `onboarding_demo_words`; read only by the web-api that runs while this release rolls out. Drop it in a
// later release.
export const onboardingDemoTranslations = pgTable(
  "onboarding_demo_translations",
  {
    sourceLang: text("source_lang").notNull(),
    headword: text("headword").notNull(),
    emoji: text("emoji").notNull(),
    /** Language code → translation, for every supported language but `source_lang`. */
    translations: jsonb("translations").$type<Record<string, string>>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.sourceLang, t.headword] })],
);

// ─────────────────────────────────────────────
// User translation templates — customizable output fields
// 1-to-1 with users. Controls which sections appear in translation output.
// ─────────────────────────────────────────────
export const userTranslationTemplates = pgTable(
  "user_translation_templates",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .unique()
      .notNull(),
    /** User-given name for this template */
    name: text("name").notNull().default("Custom"),
    /** 2-3 synonyms per language toggle */
    synonyms: boolean("synonyms").notNull().default(true),
    /** 3 contextual example sentences toggle */
    examples: boolean("examples").notNull().default(true),
    /** Up to 2 alternative translation variants toggle */
    alternatives: boolean("alternatives").notNull().default(true),
    /** Idiomatic expression type + equivalent note toggle */
    equivalentNote: boolean("equivalent_note").notNull().default(true),
    /** Connotation warnings for dangerous meanings toggle */
    connotationWarning: boolean("connotation_warning").notNull().default(true),
    /**
     * Dead since the card lost its grammar breakdown: nothing reads or writes this.
     * Still declared on purpose — `deploy.yml` migrates BEFORE it replaces the
     * containers, and `getByUserId` selects unprojected, so dropping it now would
     * make every translation fail with 42703 until the old image is gone. Drop it in
     * a later release: delete this field, `pnpm db:generate`, commit the migration.
     */
    grammarBreakdown: boolean("grammar_breakdown").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("user_translation_templates_user_id_idx").on(t.userId)],
);

// ─────────────────────────────────────────────
// User card templates — what a review card's hidden-answer front shows.
// 1-to-1 with users; no row = DEFAULT_CARD_FRONT_FIELDS (column defaults mirror it).
// ─────────────────────────────────────────────
export const userCardTemplates = pgTable("user_card_templates", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .unique()
    .notNull(),
  showSynonyms: boolean("show_synonyms").notNull().default(true),
  showExample: boolean("show_example").notNull().default(false),
  showHint: boolean("show_hint").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─────────────────────────────────────────────
// User notification templates — what an opened word notification shows.
// 1-to-1 with users; no row = DEFAULT_NOTIFICATION_TEMPLATE_FIELDS (column defaults mirror it).
// ─────────────────────────────────────────────
export const userNotificationTemplates = pgTable("user_notification_templates", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .unique()
    .notNull(),
  showSynonyms: boolean("show_synonyms").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─────────────────────────────────────────────
// Reported issues — user-submitted bugs, suggestions, and other issues
// ─────────────────────────────────────────────

export type IssueType = "bug" | "suggestion" | "other";
export type IssueStatus = "open" | "in_progress" | "resolved" | "rejected";

export const reportedIssues = pgTable(
  "reported_issues",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    type: text("type").$type<IssueType>().notNull(),
    /** The product area the reporter picked; null for reports from the bot, which does not ask. */
    area: text("area").$type<IssueArea>(),
    description: text("description").notNull(),
    /** A lesson's exercise and its version, `en.verb.past-background#l1/3@<hash>`; null for any other report. */
    contentRef: text("content_ref"),
    status: text("status").$type<IssueStatus>().default("open").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("ri_user_id_idx").on(t.userId),
    index("ri_status_idx").on(t.status),
    index("ri_content_ref_idx").on(t.contentRef).where(sql`${t.contentRef} is not null`),
  ],
);

export type ReportedIssue = typeof reportedIssues.$inferSelect;

const bytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({ dataType: () => "bytea" });

// A table of its own so listing reports never reads the pictures; the project has no object
// storage, and a report carries at most one screenshot of a few megabytes.
export const reportedIssueScreenshots = pgTable("reported_issue_screenshots", {
  issueId: integer("issue_id")
    .primaryKey()
    .references(() => reportedIssues.id, { onDelete: "cascade" }),
  /** Sniffed from the bytes on upload, never taken from the client: the admin panel serves it back. */
  mime: text("mime").$type<ScreenshotMime>().notNull(),
  data: bytea("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─────────────────────────────────────────────
// Web Push subscriptions — one row per installed web app (browser/device).
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
  },
  (t) => [index("push_subscriptions_user_idx").on(t.userId)],
);

export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;

// ─────────────────────────────────────────────
// Browser extension (Task 94)
// ─────────────────────────────────────────────

/** One row per browser whose extension may act for the learner. The token is signed, not stored; no row, no access. */
export const extensionConnections = pgTable(
  "extension_connections",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    browser: varchar("browser", { length: 40 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("extension_connections_user_idx").on(t.userId)],
);

/**
 * Short translations shared between learners, so the same word is paid for once. Deliberately has
 * no user column: it must not say who looked a word up. Language codes, not ids: a page can be in
 * a language the `languages` table does not have. Pruned by age, which also refreshes the answers.
 */
export const quickTranslations = pgTable(
  "quick_translations",
  {
    id: serial("id").primaryKey(),
    text: varchar("text", { length: 80 }).notNull(),
    sourceLang: varchar("source_lang", { length: 16 }).notNull(),
    targetLang: varchar("target_lang", { length: 16 }).notNull(),
    translation: text("translation").notNull(),
    synonyms: text("synonyms").array().notNull(),
    /** Hash of the sentence the word was read in, "" for the word alone; never the sentence itself. */
    contextKey: varchar("context_key", { length: 32 }).notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("quick_translations_context_idx").on(t.text, t.sourceLang, t.targetLang, t.contextKey),
    index("quick_translations_created_at_idx").on(t.createdAt),
  ],
);

/** The other sections of the extension's card (meaning, "what is it", etymology…), shared and pruned the same way. */
export const quickDetails = pgTable(
  "quick_details",
  {
    id: serial("id").primaryKey(),
    text: varchar("text", { length: 80 }).notNull(),
    sourceLang: varchar("source_lang", { length: 16 }).notNull(),
    section: varchar("section", { length: 20 }).notNull(),
    lang: varchar("lang", { length: 16 }).notNull(),
    contextKey: varchar("context_key", { length: 32 }).notNull(),
    lines: text("lines").array().notNull(),
    article: jsonb("article").$type<EncyclopediaArticle>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("quick_details_key_idx").on(t.text, t.sourceLang, t.section, t.lang, t.contextKey),
    index("quick_details_created_at_idx").on(t.createdAt),
  ],
);

/** The words of the day, the same for every learner of a level. Written by the seed on each deploy (`dailyWordRows`). */
export const dailyWords = pgTable(
  "daily_words",
  {
    id: serial("id").primaryKey(),
    /** CEFR level: "A1" … "C2". */
    level: varchar("level", { length: 2 }).notNull(),
    /** The word's turn within its level, from 0. */
    position: integer("position").notNull(),
    /** Language code → the word in that language; one row serves every language pair. */
    texts: jsonb("texts").$type<Record<string, string>>().notNull(),
    /** Language code → what the word means, explained in that language. */
    meanings: jsonb("meanings").$type<Record<string, string>>().notNull(),
    /** Language code → one sentence with the word, the same in every language. */
    examples: jsonb("examples").$type<Record<string, string>>().notNull(),
  },
  (t) => [uniqueIndex("daily_words_turn_idx").on(t.level, t.position)],
);

/** Which word of the day a learner was shown on each of their local days: it stays all day and does not come back soon. */
export const shownDailyWords = pgTable(
  "shown_daily_words",
  {
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    day: date("day", { mode: "string" }).notNull(),
    dailyWordId: integer("daily_word_id")
      .references(() => dailyWords.id, { onDelete: "cascade" })
      .notNull(),
    lang: varchar("lang", { length: 8 }).notNull(),
    /** The level the learner was aiming for: another goal means another word at once. */
    goalLevel: varchar("goal_level", { length: 2 }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

/** The learner's own monster and the name others know them by. A random name is given on the first visit to the site. */
export const learnerProfiles = pgTable("learner_profiles", {
  userId: integer("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  nickname: text("nickname").notNull(),
  /** `checkNickname`'s key, compared instead of lower(): that depends on the database's locale for Cyrillic. */
  nicknameKey: text("nickname_key").notNull().unique(),
  monster: jsonb("monster").$type<Monster>().notNull(),
  /** Friends see the learner's progress only after the learner turns this on. */
  showsProgress: boolean("shows_progress").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/** One row per pair, the smaller id first, so two people can never have two friendships. */
export const friendships = pgTable(
  "friendships",
  {
    lowUserId: integer("low_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    highUserId: integer("high_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    requestedBy: integer("requested_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status").$type<FriendshipStatus>().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.lowUserId, t.highUserId] }),
    index("friendships_high_user_idx").on(t.highUserId),
    index("friendships_requested_by_idx").on(t.requestedBy),
  ],
);

/** A learner's link for friends. Stored readable: it opens nothing but a friendship, and they come back for it. */
export const friendInvites = pgTable("friend_invites", {
  userId: integer("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  /** They have shared it as a call to climb together: without this a guest could make it one by the address alone. */
  climb: boolean("climb").default(false).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

/** What a learner answered about climbing with a friend; the two see each other once both rows say yes. */
export const climbCompanions = pgTable(
  "climb_companions",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    friendId: integer("friend_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    yes: boolean("yes").notNull(),
    answeredAt: timestamp("answered_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.friendId] }), index("climb_companions_friend_idx").on(t.friendId)],
);

/** A link that brings one word, for a person who is not a friend yet; taking the word makes them friends. */
export const wordLinks = pgTable(
  "word_links",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    /** A copy, as in `shared_words`: the friend gets the word that was shared, whatever happens to the entry. */
    word: jsonb("word").$type<WordToShare>().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("word_links_user_idx").on(t.userId)],
);

/** Words friends sent each other, each a copy taken when it was sent. Kept when a friendship ends, but shown to friends only. */
export const sharedWords = pgTable(
  "shared_words",
  {
    id: serial("id").primaryKey(),
    senderId: integer("sender_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    receiverId: integer("receiver_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    original: text("original").notNull(),
    /** Language codes, as in `quick_translations`: the copy must not depend on the sender's rows. */
    sourceLang: varchar("source_lang", { length: 16 }).notNull(),
    inputType: text("input_type").$type<WordToShare["inputType"]>().notNull(),
    emoji: text("emoji"),
    translations: jsonb("translations").$type<WordMeaning[]>().notNull(),
    reaction: text("reaction"),
    /** When the receiver reacted; null once the sender has seen it, or when it was taken back. */
    reactionNewAt: timestamp("reaction_new_at", { withTimezone: true }),
    /** The receiver's own entry, once they saved the word. */
    savedEntryId: integer("saved_entry_id").references(() => vocabularyEntries.id, { onDelete: "set null" }),
    seenAt: timestamp("seen_at", { withTimezone: true }),
    /** When the receiver was told of it, on an open page or in Telegram; null for a word nobody has told them of yet. */
    toldAt: timestamp("told_at", { withTimezone: true }),
    /** The link the receiver took it from; null for a word sent straight to a friend. */
    linkId: integer("link_id").references(() => wordLinks.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("shared_words_link_idx").on(t.linkId, t.receiverId),
    index("shared_words_pair_idx").on(t.senderId, t.receiverId, t.id),
    index("shared_words_unseen_idx").on(t.receiverId).where(sql`${t.seenAt} is null`),
    index("shared_words_new_reaction_idx").on(t.senderId).where(sql`${t.reactionNewAt} is not null`),
    index("shared_words_saved_entry_idx").on(t.savedEntryId),
  ],
);

/** A group of members' own dictionaries; its name is the admin's name for theirs. */
export const sharedDictionaries = pgTable("shared_dictionaries", {
  id: serial("id").primaryKey(),
  /** The longest reward step all members reached together: it picks the cover, which is never taken away. */
  teamDays: integer("team_days").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const sharedDictionaryPeople = pgTable(
  "shared_dictionary_people",
  {
    sharedId: integer("shared_id")
      .notNull()
      .references(() => sharedDictionaries.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Null while invited. Deleting one's own dictionary, on the site or in the bot, is leaving. */
    dictionaryId: integer("dictionary_id")
      .unique()
      .references(() => vocabularyDictionaries.id, { onDelete: "cascade" }),
    /** The admin is the earliest of these. */
    joinedAt: timestamp("joined_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.sharedId, t.userId] }), index("shared_dictionary_people_user_idx").on(t.userId)],
);

export const sharedDictionaryWords = pgTable(
  "shared_dictionary_words",
  {
    id: serial("id").primaryKey(),
    sharedId: integer("shared_id")
      .notNull()
      .references(() => sharedDictionaries.id, { onDelete: "cascade" }),
    original: text("original").notNull(),
    sourceLang: varchar("source_lang", { length: 16 }).notNull(),
    inputType: text("input_type").$type<WordToShare["inputType"]>().notNull(),
    emoji: text("emoji"),
    translations: jsonb("translations").$type<WordMeaning[]>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("shared_dictionary_words_word_idx").on(t.sharedId, t.sourceLang, t.original)],
);

/**
 * Who first added a word to a shared dictionary, and on which day of their own calendar: the days in a row are counted
 * from here. Kept when the word is removed, so adding the same word again is not a new day.
 */
export const sharedDictionaryAdditions = pgTable(
  "shared_dictionary_additions",
  {
    id: serial("id").primaryKey(),
    sharedId: integer("shared_id")
      .notNull()
      .references(() => sharedDictionaries.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    original: text("original").notNull(),
    sourceLang: varchar("source_lang", { length: 16 }).notNull(),
    day: date("day", { mode: "string" }).notNull(),
    removedAt: timestamp("removed_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("shared_dictionary_additions_word_idx").on(t.sharedId, t.sourceLang, t.original),
    index("shared_dictionary_additions_user_idx").on(t.userId),
  ],
);

/** Rewards a learner has earned: theirs for good, whatever happens to the dictionary. */
export const learnerRewards = pgTable(
  "learner_rewards",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reward: text("reward").$type<RewardId>().notNull(),
    earnedAt: timestamp("earned_at", { withTimezone: true }).defaultNow().notNull(),
    /** Null until the learner has been told on the site. */
    seenAt: timestamp("seen_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.reward] })],
);

/** Which entry of a member's own each shared word became. The row stays when they remove the word for themselves. */
export const sharedDictionaryWordEntries = pgTable(
  "shared_dictionary_word_entries",
  {
    wordId: integer("word_id")
      .notNull()
      .references(() => sharedDictionaryWords.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    entryId: integer("entry_id")
      .notNull()
      .references(() => vocabularyEntries.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.wordId, t.userId] }),
    index("shared_dictionary_word_entries_entry_idx").on(t.entryId),
    index("shared_dictionary_word_entries_user_idx").on(t.userId),
  ],
);

/** How a learner arranged the extension's card: sections in order, each with its mode. No row = the default card. */
export const userLookupSections = pgTable("user_lookup_sections", {
  userId: integer("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  sections: jsonb("sections").$type<StoredLookupSection[]>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Words looked up in the extension, with the page each was met on. Written only by an extension whose learner
 * switched it on: the addresses say what a person reads.
 */
export const lookupHistory = pgTable(
  "lookup_history",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    translation: text("translation"),
    context: text("context"),
    url: text("url"),
    title: text("title"),
    lookedUpAt: timestamp("looked_up_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("lookup_history_user_idx").on(t.userId, t.id)],
);

// Notification history — tracks words sent to users
// Prevents repeating the same word in recent notifications
// ─────────────────────────────────────────────
export const notificationHistory = pgTable(
  "notification_history",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    original: text("original").notNull(),
    source: text("source").notNull(), // 'srs' | 'suggested'
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("notif_hist_user_sent_idx").on(t.userId, t.sentAt)],
);

export type NotificationHistory = typeof notificationHistory.$inferSelect;

export const NOTIFICATION_DELIVERY_KINDS = [
  "word_card",
  "re_engagement",
  "dictionary_empty",
  "activation_nudge",
  "trial",
  "feature_grant",
  "release_announcement",
  "expression",
  "friend_word",
  "study_call",
] as const;

export type NotificationDeliveryKind = (typeof NOTIFICATION_DELIVERY_KINDS)[number];

/**
 * Every proactive message that reached a user's chat. Kept apart from
 * `notification_history`, which is a de-dup and one-off-claim ledger read by the
 * pickers and sweeps: a row there can mean "spent on a blocked chat", and its
 * `original` holds a word or a `[tag]`, never the message itself.
 */
export const notificationDeliveries = pgTable(
  "notification_deliveries",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    kind: varchar("kind", { length: 32 }).$type<NotificationDeliveryKind>().notNull(),
    /** The exact text handed to Telegram, markup included. */
    text: text("text").notNull(),
    /** `HTML` when `text` carries Telegram HTML markup; null for plain text. */
    parseMode: varchar("parse_mode", { length: 16 }),
    meta: jsonb("meta").$type<Record<string, string | number | null>>(),
    /**
     * The id Telegram gave the sent message. A button tap carries only this id, so it
     * is the sole handle tying a tap back to its delivery; ids are per chat, hence the
     * lookup is always scoped by user. Null on rows journaled before it was captured.
     */
    telegramMessageId: integer("telegram_message_id"),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("notif_deliveries_user_sent_idx").on(t.userId, t.sentAt),
    index("notif_deliveries_sent_idx").on(t.sentAt),
    index("notif_deliveries_user_message_idx").on(t.userId, t.telegramMessageId),
  ],
);

/**
 * Every button tapped on a journaled notification. Telegram never tells a bot that a
 * message was read, so a tap is the only per-message evidence it was opened.
 */
export const notificationInteractions = pgTable(
  "notification_interactions",
  {
    id: serial("id").primaryKey(),
    deliveryId: integer("delivery_id")
      .references(() => notificationDeliveries.id, { onDelete: "cascade" })
      .notNull(),
    /** The tapped button's verbatim callback payload, e.g. `notif:reveal:42`. */
    action: varchar("action", { length: 64 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("notif_interactions_delivery_created_idx").on(t.deliveryId, t.createdAt)],
);

// ─────────────────────────────────────────────
// Mentor messages — durable mentor-chat threads
// Telegram exposes only ONE reply level (reply_to_message), so thread
// reconstruction from a reply depends on us keeping our own
// (chat_id, telegram_message_id) → thread_id mapping. Also the raw material for
// phase-2 topic summaries (keyed by thread_id).
// ─────────────────────────────────────────────
export const mentorMessages = pgTable(
  "mentor_messages",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    chatId: bigint("chat_id", { mode: "number" }).notNull(),
    threadId: uuid("thread_id").notNull(),
    role: text("role").$type<"user" | "assistant">().notNull(),
    content: text("content").notNull(),
    telegramMessageId: bigint("telegram_message_id", { mode: "number" }).notNull(),
    interfaceLang: text("interface_lang"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("mentor_msg_chat_tgid_idx").on(t.chatId, t.telegramMessageId),
    index("mentor_msg_thread_idx").on(t.threadId, t.id),
    index("mentor_msg_user_created_idx").on(t.userId, t.createdAt),
  ],
);

export type MentorMessage = typeof mentorMessages.$inferSelect;

// ─────────────────────────────────────────────
// Live conversations (Task 90) — text only; audio is never stored.
// `speech_seconds` (both sides) is what the monthly minutes pool counts.
// ─────────────────────────────────────────────
export const conversationSessions = pgTable(
  "conversation_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    // A lesson (Task 92) is a recording of a class with a human teacher; `source` says how it was heard.
    kind: text("kind").$type<ConversationKind>().notNull().default("talk"),
    source: text("source").$type<LessonSource>(),
    lang: text("lang").notNull(),
    topic: text("topic"),
    tone: text("tone"),
    voice: text("voice").notNull(),
    status: text("status").$type<ConversationStatus>().notNull().default("live"),
    speechSeconds: real("speech_seconds").notNull().default(0),
    review: jsonb("review").$type<ConversationReview>(),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true }).defaultNow().notNull(),
    // Set when the bot claims the review to send it to Telegram; null = not sent yet.
    reviewSentAt: timestamp("review_sent_at", { withTimezone: true }),
  },
  (t) => [
    index("conversation_sessions_user_started_idx").on(t.userId, t.startedAt),
    index("conversation_sessions_unsent_review_idx")
      .on(t.endedAt)
      .where(sql`${t.reviewSentAt} is null and ${t.status} = 'reviewed'`),
  ],
);

export const conversationTurns = pgTable(
  "conversation_turns",
  {
    id: serial("id").primaryKey(),
    sessionId: uuid("session_id")
      .references(() => conversationSessions.id, { onDelete: "cascade" })
      .notNull(),
    role: text("role").$type<ConversationRole>().notNull(),
    text: text("text").notNull(),
    // A lesson's place in the recording: its two tracks are transcribed out of order.
    offsetMs: integer("offset_ms"),
    durationMs: integer("duration_ms"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("conversation_turns_session_idx").on(t.sessionId, t.id)],
);

// ─────────────────────────────────────────────
// Learning mistakes (Task 90) — every section's mistakes, reviewed on their own SM-2
// schedule until answered right RESOLVE_STREAK times in a row. `turn_id` is a plain
// integer, not a foreign key: a merged turn deletes its mistakes explicitly.
// ─────────────────────────────────────────────
export const learningMistakes = pgTable(
  "learning_mistakes",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    source: text("source").$type<MistakeSource>().notNull(),
    sessionId: uuid("session_id").references(() => conversationSessions.id, { onDelete: "set null" }),
    turnId: integer("turn_id"),
    lang: text("lang").notNull(),
    context: text("context").notNull(),
    fragment: text("fragment").notNull(),
    correction: text("correction").notNull(),
    category: text("category").notNull(),
    explanation: text("explanation").notNull(),
    example: text("example").notNull().default(""),
    srsEaseFactor: real("srs_ease_factor").notNull().default(2.5),
    srsInterval: integer("srs_interval").notNull().default(0),
    srsReviewCount: integer("srs_review_count").notNull().default(0),
    srsStreak: integer("srs_streak").notNull().default(0),
    srsDueDate: timestamp("srs_due_date", { withTimezone: true }).defaultNow().notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("learning_mistakes_user_due_idx").on(t.userId, t.srsDueDate),
    index("learning_mistakes_session_idx").on(t.sessionId),
    index("learning_mistakes_turn_idx").on(t.turnId),
  ],
);

// ─────────────────────────────────────────────
// Release announcement deliveries — one successful send per release/user/group
// ─────────────────────────────────────────────
export const releaseAnnouncementDeliveries = pgTable(
  "release_announcement_deliveries",
  {
    releaseId: text("release_id").notNull(),
    audienceGroup: audienceGroupEnum("audience_group").notNull(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.releaseId, t.audienceGroup, t.userId] }),
    index("release_announcement_deliveries_user_idx").on(t.userId),
  ],
);

export type ReleaseAnnouncementDelivery = typeof releaseAnnouncementDeliveries.$inferSelect;

// ─────────────────────────────────────────────
// Bot sessions — grammY session storage
// Stores per-chat/user bot session state so interactions survive restarts.
// ─────────────────────────────────────────────
export const botSessions = pgTable(
  "bot_sessions",
  {
    key: text("key").primaryKey(),
    data: jsonb("data").$type<unknown>().notNull(),
    version: integer("version").default(1).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("bot_sessions_updated_at_idx").on(t.updatedAt)],
);

export type BotSession = typeof botSessions.$inferSelect;

// ─────────────────────────────────────────────
// Admin roles
// ─────────────────────────────────────────────
export const adminRoleEnum = pgEnum("admin_role", ["superadmin", "admin"]);

// ─────────────────────────────────────────────
// Admin users — web panel authentication
// ─────────────────────────────────────────────
export const adminUsers = pgTable(
  "admin_users",
  {
    id: serial("id").primaryKey(),
    email: varchar("email", { length: 255 }).notNull().unique(),
    /** bcrypt hash */
    passwordHash: varchar("password_hash", { length: 255 }).notNull(),
    role: adminRoleEnum("role").default("admin").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("admin_users_email_idx").on(t.email)],
);

export type AdminUser = typeof adminUsers.$inferSelect;

// ─────────────────────────────────────────────
// System settings — generic key-value store (JSONB values)
// Covers: AI generation defaults, SRS params, notification defaults,
// feature flags, etc.
// ─────────────────────────────────────────────
export const systemSettings = pgTable("system_settings", {
  key: varchar("key", { length: 255 }).primaryKey(),
  value: jsonb("value").notNull(),
  description: text("description"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type SystemSetting = typeof systemSettings.$inferSelect;

// ─────────────────────────────────────────────
// Rate limit plans — admin-configurable per-plan limits
// ─────────────────────────────────────────────
/** How a plan's video allowance is counted. `none` = video feature not available. */
export const videoWindowEnum = pgEnum("video_window", ["none", "lifetime", "monthly"]);

export const rateLimitPlans = pgTable("rate_limit_plans", {
  /** Plan name: "free", "plus", "pro", "unlimited" */
  name: varchar("name", { length: 50 }).primaryKey(),
  label: varchar("label", { length: 100 }).notNull(),
  /** Max top-level translations per calendar month (UTC). null = unlimited */
  translationLimit: integer("translation_limit"),
  /** Cost per single translation request */
  creditCost: integer("credit_cost").default(1).notNull(),
  /** Max video analyses allowed within `videoWindow`. null = unlimited */
  videoLimit: integer("video_limit"),
  /** Window the video allowance is measured over. `none` = feature disabled for this plan. */
  videoWindow: videoWindowEnum("video_window").default("none").notNull(),
  /**
   * Max mentor turns per UTC day. `null` = unlimited. Separate from the credit
   * meter because the mentor model is priced above the translate default: the
   * unmetered Plus plan still needs a ceiling on the expensive calls, while Pro
   * sells the unlimited mentor.
   */
  mentorDailyLimit: integer("mentor_daily_limit"),
  /**
   * Max grammar checks per UTC day. `null` = unlimited, `0` = not in the plan.
   * The `-1` default is the "never configured" sentinel: NULL already means
   * unlimited, so a plain nullable ADD COLUMN would have made every existing plan
   * (free included) unlimited. The deploy's backfill
   * (`grammar-check-limit-backfill.ts`) replaces -1 with the plan's default; no
   * write path ever stores -1, so the backfill can never undo an admin's choice.
   */
  grammarCheckDailyLimit: integer("grammar_check_daily_limit").default(-1),
  /**
   * Credits per UTC day this plan's users can never exceed — the operational
   * guard on the AI bill, not a product limit. NULL means "use the built-in
   * default", never "no ceiling": an unlimited plan still has to have a norm,
   * and a plan row created without this column must not reopen that hole.
   */
  dailyCreditCeiling: integer("daily_credit_ceiling"),
  /**
   * Price in euro cents (`PLAN_CURRENCY`); the column name predates the switch from USD. `null` = not for sale
   * (the free plan). Deliberately NOT a billing price: real charges will pin an
   * immutable `plan_prices` version per subscription (tech-req 16 §4.1), so this
   * column only drives copy and is safe for an admin to edit at any time.
   */
  priceUsdCents: integer("price_usd_cents"),
  isActive: boolean("is_active").default(true).notNull(),
  /** Users are reassigned here when another plan is deleted. Exactly one default is expected. */
  isDefault: boolean("is_default").default(false).notNull(),
  /**
   * The AI model this plan's users are served by. `null` = use the globally
   * default model (`ai_models.is_default`). This replaced an implicit rule where a
   * plan's model was "the default model if the plan was allowed to use it,
   * otherwise the alphabetically first allowed model" — unreadable in the admin
   * panel and impossible to predict. Routing is now one explicit choice per plan.
   */
  aiModelId: varchar("ai_model_id", { length: 255 }).references(() => aiModels.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type RateLimitPlan = typeof rateLimitPlans.$inferSelect;

// ─────────────────────────────────────────────
// AI request latency metrics — one row per AI adapter request
// ─────────────────────────────────────────────
export const aiRequestLatencies = pgTable(
  "ai_request_latencies",
  {
    id: serial("id").primaryKey(),
    /** OpenRouter model ID, e.g. "openai/gpt-4o" */
    modelId: varchar("model_id", { length: 255 }).notNull(),
    /** AI adapter method that produced the request */
    requestKind: text("request_kind").$type<"object" | "text" | "chat" | "speech" | "transcription">().notNull(),
    durationMs: integer("duration_ms").notNull(),
    inputTokens: integer("input_tokens").default(0).notNull(),
    outputTokens: integer("output_tokens").default(0).notNull(),
    costUsd: real("cost_usd").default(0).notNull(),
    success: boolean("success").notNull(),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    error: text("error"),
    /** NULL = the call ran outside any known feature, or before features were recorded (2026-12-24). */
    feature: varchar("feature", { length: 64 }).$type<ProductFeature>(),
    channel: varchar("channel", { length: 16 }).$type<FeatureChannel>(),
    /** The user's plan when the call was made, not their plan today. */
    plan: varchar("plan", { length: 32 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("ai_req_latency_model_date_idx").on(t.modelId, t.createdAt),
    index("ai_req_latency_created_at_idx").on(t.createdAt),
  ],
);

export type AIRequestLatency = typeof aiRequestLatencies.$inferSelect;

// ─────────────────────────────────────────────
// Translation request timing — segment-level performance metrics
// Tracks preflight, DB lookup, AI request, and total duration per request
// ─────────────────────────────────────────────
export const translationRequestTimings = pgTable(
  "translation_request_timings",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    /** Request type: 'translate', 'regen', 'mistype-confirm' */
    requestType: text("request_type").notNull(),
    /** Preflight: settings lookup, language detection, rate limit check (ms) */
    preflightMs: integer("preflight_ms").notNull(),
    /** DB lookup: dictionary context, template lookup (ms) */
    dbLookupMs: integer("db_lookup_ms").notNull(),
    /** AI request: OpenRouter API call (ms) */
    aiRequestMs: integer("ai_request_ms").notNull(),
    /** Total end-to-end duration (ms) */
    totalMs: integer("total_ms").notNull(),
    /** OpenRouter model used */
    modelId: varchar("model_id", { length: 255 }),
    /** Source language code */
    sourceLang: text("source_lang"),
    /** Target language codes */
    targetLangs: text("target_langs").array(),
    /** Input classification: 'word', 'phrase', 'sentence' */
    inputType: text("input_type"),
    /** Whether the request succeeded */
    success: boolean("success").notNull(),
    /** Error message on failure */
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("trt_user_id_idx").on(t.userId),
    index("trt_created_at_idx").on(t.createdAt),
    index("trt_request_type_idx").on(t.requestType),
  ],
);

export type TranslationRequestTiming = typeof translationRequestTimings.$inferSelect;

// ─────────────────────────────────────────────
// Language detection events — mistype flow analytics (Task 58)
// Tracks when detection fails (warning shown) and user outcome (confirmed/cancelled)
// ─────────────────────────────────────────────
export const languageDetectionEvents = pgTable(
  "language_detection_events",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    /** Event type: 'warning_shown', 'confirmed', 'cancelled' */
    eventType: text("event_type").notNull(),
    /** Input text that could not be detected */
    word: text("word").notNull(),
    /** Fallback source language used for the mistype flow */
    sourceLang: text("source_lang"),
    /** Fallback target languages */
    targetLangs: text("target_langs").array(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("lde_user_id_idx").on(t.userId),
    index("lde_created_at_idx").on(t.createdAt),
    index("lde_event_type_idx").on(t.eventType),
  ],
);

export type LanguageDetectionEvent = typeof languageDetectionEvents.$inferSelect;

// ─────────────────────────────────────────────
// AI models — admin-configurable model registry
// ─────────────────────────────────────────────
export const aiModels = pgTable("ai_models", {
  /** OpenRouter model ID, e.g. "openai/gpt-4o" */
  id: varchar("id", { length: 255 }).primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  provider: varchar("provider", { length: 100 }).notNull(),
  maxTokens: integer("max_tokens").notNull(),
  costPer1kInput: real("cost_per_1k_input").notNull(),
  costPer1kOutput: real("cost_per_1k_output").notNull(),
  isEnabled: boolean("is_enabled").default(true).notNull(),
  /** Default cost fallback for unknown models */
  isDefault: boolean("is_default").default(false).notNull(),
  /**
   * The model the AI failover retries on when the primary (default) model fails.
   * Admin-managed here rather than hardcoded in the bot, so a bad fallback can be
   * swapped without a redeploy. At most one row carries it (see
   * `aiModelRepository.setFallback`).
   */
  isFallback: boolean("is_fallback").default(false).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type AIModelRow = typeof aiModels.$inferSelect;

// ─────────────────────────────────────────────
// Plan feature access — which premium features each plan unlocks
// A junction gating feature keys per plan.
// ─────────────────────────────────────────────
export const planFeatureAccess = pgTable(
  "plan_feature_access",
  {
    planName: varchar("plan_name", { length: 50 })
      .notNull()
      .references(() => rateLimitPlans.name, { onDelete: "cascade" }),
    /** Feature key, e.g. "etymology", "pronunciation", "mentor" */
    featureKey: varchar("feature_key", { length: 100 }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.planName, t.featureKey] }),
    index("plan_feature_access_feature_idx").on(t.featureKey),
  ],
);

export type PlanFeatureAccess = typeof planFeatureAccess.$inferSelect;

// ─────────────────────────────────────────────
// Personal features — opened for one account on top of its plan
// ─────────────────────────────────────────────
export const promoCodes = pgTable("promo_codes", {
  /** Upper case, see `normalizePromoCode` in core. */
  code: varchar("code", { length: 32 }).primaryKey(),
  features: jsonb("features").$type<string[]>().notNull(),
  /** How much of a feature it gives, by feature key; NULL = nothing here has a number of its own. */
  limits: jsonb("limits").$type<Record<string, { count: number; window: "day" }>>(),
  /** A whole plan instead of features (then `features` is empty and `days` is set). */
  plan: varchar("plan", { length: 50 }).$type<"plus" | "pro">(),
  /** Days of access from each person's own activation; NULL = forever. */
  days: integer("days"),
  /** NULL = any number of accounts. */
  maxActivations: integer("max_activations"),
  /** A counter, not a count of grants: deleting an account must not hand its place to someone else. */
  activations: integer("activations").default(0).notNull(),
  validUntil: timestamp("valid_until", { withTimezone: true }),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const featureGrants = pgTable(
  "feature_grants",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    /** A copy: changing a code later must not change what people already received. */
    features: jsonb("features").$type<string[]>().notNull(),
    /** Copied with them, see `promo_codes.limits`. */
    limits: jsonb("limits").$type<Record<string, { count: number; window: "day" }>>(),
    /** A whole plan instead of features. */
    plan: varchar("plan", { length: 50 }).$type<"plus" | "pro">(),
    /** The ledger period a given plan runs on. */
    subscriptionId: integer("subscription_id").references(() => subscriptions.id, { onDelete: "set null" }),
    /** NULL = opened by hand in the admin panel. */
    promoCode: varchar("promo_code", { length: 32 }).references(() => promoCodes.code),
    grantedAt: timestamp("granted_at", { withTimezone: true }).defaultNow().notNull(),
    /** NULL = forever. */
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    /** When the one extension for studying was given. */
    extendedAt: timestamp("extended_at", { withTimezone: true }),
    /** When the ending was announced; it is announced once. */
    noticedAt: timestamp("noticed_at", { withTimezone: true }),
    /** The announcement waits on the website, for someone Telegram could not reach. */
    // Unused since the website stopped mentioning the ending (2026-12-24); drop once no deployed version reads it.
    noticeOnSite: boolean("notice_on_site").default(false).notNull(),
  },
  (t) => [
    // One account uses a code once. NULLs are distinct, so grants by hand are not limited.
    uniqueIndex("feature_grants_user_code_idx").on(t.userId, t.promoCode),
    index("feature_grants_promo_code_idx").on(t.promoCode),
    index("feature_grants_subscription_idx").on(t.subscriptionId),
    index("feature_grants_expires_at_idx").on(t.expiresAt),
  ],
);

// ─────────────────────────────────────────────
// Translation output presets — admin-configurable
// ─────────────────────────────────────────────
export const translationPresets = pgTable("translation_presets", {
  name: varchar("name", { length: 100 }).primaryKey(),
  label: varchar("label", { length: 255 }).notNull(),
  config: jsonb("config")
    .$type<{
      synonyms: boolean;
      examples: boolean;
      alternatives: boolean;
      equivalentNote: boolean;
      connotationWarning: boolean;
    }>()
    .notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type TranslationPreset = typeof translationPresets.$inferSelect;

// ─────────────────────────────────────────────
// User learning languages — per-language proficiency level
// Extends the text[] learningLangs in userLanguageSettings with per-language metadata
// ─────────────────────────────────────────────
export const userLearningLanguages = pgTable(
  "user_learning_languages",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    languageCode: text("language_code").notNull(),
    /** CEFR proficiency level: A1, A2, B1, B2, C1, C2 */
    proficiencyLevel: text("proficiency_level").default("B1").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("ull_user_lang_idx").on(t.userId, t.languageCode), index("ull_user_id_idx").on(t.userId)],
);

export type UserLearningLanguage = typeof userLearningLanguages.$inferSelect;

// ─────────────────────────────────────────────
// Placement results — the level a learner really has, one row per test taken (Task 100).
// The newest row of a language is the current level; `proficiency_level` above is the goal.
// ─────────────────────────────────────────────
export const placementResults = pgTable(
  "placement_results",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    lang: text("lang").notNull(),
    /** Null: still on the way to A1. */
    fromLevel: text("from_level").$type<PlacementLevel>(),
    /** Null: above everything the test asks. */
    toLevel: text("to_level").$type<PlacementLevel>(),
    answers: text("answers").notNull(),
    missed: text("missed").array().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("placement_results_user_lang_idx").on(t.userId, t.lang, t.createdAt)],
);

/** What a learner chose and ticked on the Path of one language. */
export const learningPaths = pgTable(
  "learning_paths",
  {
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    lang: text("lang").notNull(),
    /** Minutes a day the learner wants to give. */
    minutes: integer("minutes").default(30).notNull(),
    /** Skill ids of core `pathStages`; read through `doneSkills`. */
    steps: text("steps").array().default([]).notNull(),
    /** `YYYY-MM-DD` on the learner's calendar. */
    practicedOn: text("practiced_on"),
    /** The local day the learner last set out on the plan; while it is today, the site leads through it. */
    startedOn: text("started_on"),
    /** When the model last summed up the week, and what it said (core `advice.ts`). */
    advisedAt: timestamp("advised_at", { withTimezone: true }),
    advice: jsonb("advice").$type<PathAdvice>(),
    /** The same for the month. */
    monthAt: timestamp("month_at", { withTimezone: true }),
    month: jsonb("month").$type<PathMonth>(),
    /** The learner's words to themselves; nobody else reads them. */
    note: text("note"),
    /** The short route under way: 7, 14 or 30 days of study (core `short-plan.ts`), from this local day. */
    shortDays: integer("short_days"),
    shortFrom: text("short_from"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.lang] })],
);

/** What was done on the Path and nothing else keeps: scenes, ticks, summaries. Rows are only added. */
export const pathJournal = pgTable(
  "path_journal",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    lang: text("lang").notNull(),
    deed: jsonb("deed").$type<PathDeed>().notNull(),
    at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("path_journal_user_idx").on(t.userId, t.at)],
);

/** Lessons written beforehand (Task 102). Rows come by migration alone; `retired_at` takes one away, nothing is deleted. */
export const studyItems = pgTable(
  "study_items",
  {
    /** `en.verb.past-background`: progress is kept by it. */
    id: text("id").primaryKey(),
    lang: text("lang").notNull(),
    /** Version of the shape of `body`: a migration runs before the containers that know it. */
    format: integer("format").notNull(),
    hash: text("hash").notNull(),
    body: jsonb("body").$type<GrammarTopic>().notNull(),
    retiredAt: timestamp("retired_at", { withTimezone: true }),
  },
  (t) => [index("study_items_lang_idx").on(t.lang)],
);

/** Everything in a lesson that depends on the interface language. */
export const studyTexts = pgTable(
  "study_texts",
  {
    itemId: text("item_id")
      .references(() => studyItems.id, { onDelete: "cascade" })
      .notNull(),
    uiLang: text("ui_lang").notNull(),
    body: jsonb("body").$type<GrammarTexts>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.uiLang] })],
);

/** Read by a native, taken down, put back. Rows are only added; the last one of a ref and its hash is in force. */
export const studyMarks = pgTable(
  "study_marks",
  {
    id: serial("id").primaryKey(),
    ref: text("ref").notNull(),
    hash: text("hash").notNull(),
    mark: text("mark").$type<StudyMarkKind>().notNull(),
    /** Null: taken down by itself, after complaints. */
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("study_marks_ref_idx").on(t.ref)],
);

/** Lessons of a learner, the same rows for the grammar track and for the Path. */
export const studyProgress = pgTable(
  "study_progress",
  {
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    lang: text("lang").notNull(),
    lessonId: text("lesson_id").notNull(),
    part: integer("part").default(0).notNull(),
    answers: jsonb("answers").$type<Record<string, string>>().default({}).notNull(),
    /** Version of the lesson the last answers were given to. */
    contentHash: text("content_hash").notNull(),
    /** Plan on the day it began: a trial does not use up the free lessons. */
    plan: text("plan").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    /** `YYYY-MM-DD` on the learner's calendar. */
    finishedDay: text("finished_day"),
  },
  (t) => [primaryKey({ columns: [t.userId, t.lang, t.lessonId] })],
);

/** When a finished grammar topic comes back to its learner. */
export const grammarTopics = pgTable(
  "grammar_topics",
  {
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    lang: text("lang").notNull(),
    topicId: text("topic_id").notNull(),
    step: integer("step").notNull(),
    dueOn: text("due_on"),
    weak: boolean("weak").default(false).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.lang, t.topicId] })],
);

/** How often each answer to an exercise is given. No learner is named: it only shows which questions mislead. */
export const studyAnswerStats = pgTable(
  "study_answer_stats",
  {
    ref: text("ref").notNull(),
    hash: text("hash").notNull(),
    answer: text("answer").notNull(),
    count: integer("count").default(0).notNull(),
  },
  (t) => [primaryKey({ columns: [t.ref, t.hash, t.answer] })],
);

/** Days on which a learner studied, for the rewards: `momentum_events` they come from is pruned after 90 days. */
export const studyDays = pgTable(
  "study_days",
  {
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    day: text("day").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

// ─────────────────────────────────────────────
// Video vocabulary — YouTube video processing requests
// ─────────────────────────────────────────────
export const videoProcesses = pgTable(
  "video_processes",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    /** YouTube video ID (e.g. "dQw4w9WgXcQ") */
    videoId: text("video_id").notNull(),
    videoUrl: text("video_url").notNull(),
    title: text("title"),
    /** Who published it; null for a video added before this was kept. */
    channel: text("channel"),
    durationSeconds: integer("duration_seconds"),
    /** Transcript language code (ISO 639-1) */
    language: text("language").notNull(),
    /** 'manual' | 'auto-generated' */
    transcriptType: text("transcript_type"),
    /** 'pending' | 'processing' | 'completed' | 'failed' */
    status: text("status").$type<"pending" | "processing" | "completed" | "failed">().default("pending").notNull(),
    errorMessage: text("error_message"),
    /**
     * The one free video offered from the onboarding suggestions (Task 72). Free
     * plan allowance is 3 *lifetime*, so spending one on a demo the user has not
     * yet seen the value of is a third of everything they get. Trial rows are
     * excluded from both usage counts; one per user, enforced by
     * `hasCompletedTrial`.
     */
    isTrial: boolean("is_trial").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("vp_user_id_idx").on(t.userId),
    index("vp_video_lang_idx").on(t.videoId, t.language),
    index("vp_user_status_idx").on(t.userId, t.status),
  ],
);

export type VideoProcess = typeof videoProcesses.$inferSelect;
export type VideoProcessStatus = "pending" | "processing" | "completed" | "failed";

// ─────────────────────────────────────────────
// Video phrases — extracted phrases from video transcripts
// ─────────────────────────────────────────────
export const videoPhrases = pgTable(
  "video_phrases",
  {
    id: serial("id").primaryKey(),
    videoProcessId: integer("video_process_id")
      .references(() => videoProcesses.id, { onDelete: "cascade" })
      .notNull(),
    phrase: text("phrase").notNull(),
    /** Translation of the phrase into user's native language */
    nativeTranslation: text("native_translation"),
    /** Emoji representing the phrase */
    emoji: text("emoji"),
    /** 'word' | 'idiom' | 'collocation' | 'phrasal_verb' */
    phraseType: text("phrase_type"),
    /** CEFR level: A1-C2 */
    level: text("level"),
    /** Sentence from transcript where the phrase appears */
    context: text("context"),
    /** Position in video (seconds) for deep link */
    timestampSeconds: integer("timestamp_seconds"),
    /** Learning value rank (1 = most useful) */
    sortOrder: integer("sort_order").notNull(),
    /** Set when user saves phrase to vocabulary dictionary */
    savedEntryId: integer("saved_entry_id").references(() => vocabularyEntries.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("vph_process_sort_idx").on(t.videoProcessId, t.sortOrder)],
);

export type VideoPhrase = typeof videoPhrases.$inferSelect;

// ─────────────────────────────────────────────
// Video transcript cache — shared across users
// Avoids re-fetching the same transcript from YouTube
// ─────────────────────────────────────────────
export const videoTranscriptCache = pgTable(
  "video_transcript_cache",
  {
    id: serial("id").primaryKey(),
    videoId: text("video_id").notNull(),
    language: text("language").notNull(),
    transcript: text("transcript").notNull(),
    /** 'manual' | 'auto-generated' */
    transcriptType: text("transcript_type"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("vtc_video_lang_idx").on(t.videoId, t.language)],
);

export type VideoTranscriptCache = typeof videoTranscriptCache.$inferSelect;

/** What a creator's channel says of itself: the picture, and the words `video_creator_abouts` is written from. */
export const videoCreatorAvatars = pgTable(
  "video_creator_avatars",
  {
    language: text("language").notNull(),
    /** `VideoCreator.id` in core's catalogue. */
    creatorId: text("creator_id").notNull(),
    avatarUrl: text("avatar_url"),
    /** Null: the channel was not read yet. */
    description: text("description"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.language, t.creatorId] })],
);

/** One line on what a creator is about, written by a model once per reader's language. */
export const videoCreatorAbouts = pgTable(
  "video_creator_abouts",
  {
    language: text("language").notNull(),
    creatorId: text("creator_id").notNull(),
    readerLang: text("reader_lang").notNull(),
    about: text("about").notNull(),
  },
  (t) => [primaryKey({ columns: [t.language, t.creatorId, t.readerLang] })],
);

/** The day's videos per learning language; the next day's replace them, so the table never grows. */
export const videoFreshPicks = pgTable("video_fresh_picks", {
  language: text("language").primaryKey(),
  /** `YYYY-MM-DD`, UTC. */
  day: text("day").notNull(),
  videos: jsonb("videos").$type<FoundVideo[]>().notNull(),
});

/** A title in a reader's language, kept by its own text: see `translateVideoTitle`. */
export const videoTitleTranslations = pgTable(
  "video_title_translations",
  {
    title: varchar("title", { length: 200 }).notNull(),
    targetLang: varchar("target_lang", { length: 16 }).notNull(),
    translation: text("translation").notNull(),
  },
  (t) => [primaryKey({ columns: [t.title, t.targetLang] })],
);

/** What a learner likes of the offered videos and channels. */
export const videoLikes = pgTable(
  "video_likes",
  {
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    /** YouTube's own id of a video or a channel; the two never look alike. */
    targetId: text("target_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.targetId] }), index("video_likes_target_idx").on(t.targetId)],
);

/** Channels learners recommended to each other, the refused ones too: each is checked once. */
export const videoChannelRecommendations = pgTable(
  "video_channel_recommendations",
  {
    language: text("language").notNull(),
    channelId: text("channel_id").notNull(),
    name: text("name").notNull(),
    fit: boolean("fit").notNull(),
    /** Null once that learner's account is gone; the channel stays for the others. */
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.language, t.channelId] }),
    index("video_channel_recommendations_user_idx").on(t.userId, t.createdAt),
  ],
);

// ─────────────────────────────────────────────
// Article vocabulary — a web article the learner sent, cleaned to its body
// ─────────────────────────────────────────────
export const articleProcesses = pgTable(
  "article_processes",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    /** The page after redirects, without the fragment — one run per user and URL. */
    url: text("url").notNull(),
    title: text("title").notNull(),
    siteName: text("site_name"),
    /** Article language code (ISO 639-1): the page's declared language, else the learner's first learning language. */
    language: text("language").notNull(),
    /** The cleaned, length-capped body the extraction reads — kept so confirm never re-fetches the page. */
    content: text("content").notNull(),
    wordCount: integer("word_count").notNull(),
    /** The page was longer than the cap; only its beginning was kept. */
    truncated: boolean("truncated").default(false).notNull(),
    status: text("status").$type<"pending" | "processing" | "completed" | "failed">().default("pending").notNull(),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("ap_user_created_idx").on(t.userId, t.createdAt), index("ap_user_url_idx").on(t.userId, t.url)],
);

export type ArticleProcess = typeof articleProcesses.$inferSelect;

export const articlePhrases = pgTable(
  "article_phrases",
  {
    id: serial("id").primaryKey(),
    articleProcessId: integer("article_process_id")
      .references(() => articleProcesses.id, { onDelete: "cascade" })
      .notNull(),
    phrase: text("phrase").notNull(),
    nativeTranslation: text("native_translation"),
    emoji: text("emoji"),
    /** 'word' | 'phrase' | 'idiom' | 'collocation' */
    phraseType: text("phrase_type"),
    /** CEFR level: A1-C2 */
    level: text("level"),
    /** The sentence from the article where the phrase appears */
    context: text("context"),
    /** Learning value rank (1 = most useful) */
    sortOrder: integer("sort_order").notNull(),
    savedEntryId: integer("saved_entry_id").references(() => vocabularyEntries.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("aph_process_sort_idx").on(t.articleProcessId, t.sortOrder)],
);

export type ArticlePhrase = typeof articlePhrases.$inferSelect;

// ─────────────────────────────────────────────
// Subscriptions — recurring paid plan state (source of truth for lifecycle)
// users.subscriptionPlan stays the fast pointer read by the entitlements resolver.
// ─────────────────────────────────────────────
export const subscriptions = pgTable(
  "subscriptions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    /** Plan the subscription grants: "plus" | "pro" (references rate_limit_plans.name) */
    plan: varchar("plan", { length: 50 })
      .notNull()
      .references(() => rateLimitPlans.name),
    /** 'active' | 'past_due' | 'canceled' | 'expired' */
    status: text("status").$type<"active" | "past_due" | "canceled" | "expired">().default("active").notNull(),
    /** Payment provider: "mock" now, "mollie" later */
    provider: varchar("provider", { length: 50 }).default("mock").notNull(),
    /** Provider-side subscription id (null for mock) */
    externalId: text("external_id"),
    /** When the currently-paid period ends; cron sweeps rows past this. */
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }).notNull(),
    /** Set when the customer turned the monthly charge off; the sweep then lets the period run out. */
    renewalCanceledAt: timestamp("renewal_canceled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("subscriptions_user_idx").on(t.userId),
    index("subscriptions_status_period_idx").on(t.status, t.currentPeriodEnd),
  ],
);

export type Subscription = typeof subscriptions.$inferSelect;
export type SubscriptionStatus = "active" | "past_due" | "canceled" | "expired";

// Payments — one row per charge from any channel (web card gateway, later Stars).
// `(provider, charge_id)` is unique: the exactly-once anchor a repeated provider
// notification hits instead of granting twice (tech-req 16 §4.1).
export const payments = pgTable(
  "payments",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    plan: varchar("plan", { length: 50 })
      .notNull()
      .references(() => rateLimitPlans.name),
    provider: varchar("provider", { length: 50 }).notNull(),
    chargeId: text("charge_id").notNull(),
    amountMinor: integer("amount_minor").notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    status: text("status").$type<"pending" | "paid" | "failed">().notNull(),
    subscriptionId: integer("subscription_id").references(() => subscriptions.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("payments_provider_charge_idx").on(t.provider, t.chargeId),
    index("payments_subscription_idx").on(t.subscriptionId),
    index("payments_user_idx").on(t.userId),
  ],
);

// ─────────────────────────────────────────────
// TTS cache — synthesized pronunciations, keyed by Telegram file_id
// ─────────────────────────────────────────────
/**
 * One row per successfully synthesized pronunciation. The payload we keep is the
 * Telegram `file_id`, not the audio: re-sending a `file_id` costs neither an
 * OpenRouter call nor an upload, which is what makes the button free to press
 * repeatedly.
 *
 * The cache is deliberately global rather than per-user — a `file_id` is scoped to
 * the bot token, so any row is resendable to any chat this bot serves, and the same
 * word in the same language sounds the same for everyone.
 *
 * `modelId` and `voice` are part of the key so switching either in the admin
 * settings invalidates the old audio by construction instead of serving a voice the
 * admin just changed away from.
 */
export const ttsCache = pgTable(
  "tts_cache",
  {
    id: serial("id").primaryKey(),
    /** SHA-256 of the normalized text — keeps the unique index narrow and fixed-width. */
    textHash: varchar("text_hash", { length: 64 }).notNull(),
    /** The spoken text itself, kept for debugging and admin inspection. */
    text: text("text").notNull(),
    langCode: varchar("lang_code", { length: 16 }).notNull(),
    /** OpenRouter speech model that produced this audio. */
    modelId: varchar("model_id", { length: 255 }).notNull(),
    /** Voice used; empty string for models with no voice concept. */
    voice: varchar("voice", { length: 64 }).default("").notNull(),
    telegramFileId: text("telegram_file_id").notNull(),
    /** Characters billed for this synthesis — the unit OpenRouter charges on. */
    charCount: integer("char_count").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }).defaultNow().notNull(),
    useCount: integer("use_count").default(1).notNull(),
  },
  (t) => [
    uniqueIndex("tts_cache_key_idx").on(t.textHash, t.langCode, t.modelId, t.voice),
    // Supports future least-recently-used eviction; nothing prunes yet by design.
    index("tts_cache_last_used_idx").on(t.lastUsedAt),
  ],
);

export type TtsCacheRow = typeof ttsCache.$inferSelect;

// ─────────────────────────────────────────────
// Word picker — curated "angles" on a language, authored in the admin panel
// and offered to the user as the first step in the main menu.
// ─────────────────────────────────────────────
export const wordPickerPresets = pgTable(
  "word_picker_presets",
  {
    id: serial("id").primaryKey(),
    /** Stable key the seeder matches on, so an admin-edited preset survives re-seeding. */
    slug: varchar("slug", { length: 64 }).notNull(),
    emoji: varchar("emoji", { length: 16 }).default("✨").notNull(),
    /** Shown when the user's interface language has no entry in `titleI18n`. */
    title: varchar("title", { length: 120 }).notNull(),
    /** Interface-language code → title. Partial by design; missing codes fall back to `title`. */
    titleI18n: jsonb("title_i18n").$type<Record<string, string>>().default({}).notNull(),
    /** The instruction handed to the model — the angle itself. */
    prompt: text("prompt").notNull(),
    /** Learning languages this angle is offered for; empty means every language. */
    learningLangs: text("learning_langs").array().default(sql`ARRAY[]::text[]`).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("wpp_slug_idx").on(t.slug), index("wpp_active_order_idx").on(t.isActive, t.sortOrder)],
);

export type WordPickerPreset = typeof wordPickerPresets.$inferSelect;

/** One generated set: a user tapped one angle for one learning language. */
export const wordPickerRuns = pgTable(
  "word_picker_runs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    /**
     * The angle this set came from. `set null` rather than cascade: deleting a
     * preset in the admin panel must not delete word sets users are still
     * browsing, which is why the title is snapshotted alongside it.
     */
    presetId: integer("preset_id").references(() => wordPickerPresets.id, { onDelete: "set null" }),
    /** The learner's own topic the set is on (`LEARNING_TOPICS` in core, or their words); null for a preset. */
    topic: text("topic"),
    /** Preset title as shown when the set was generated. */
    presetTitle: varchar("preset_title", { length: 120 }).notNull(),
    presetEmoji: varchar("preset_emoji", { length: 16 }).default("✨").notNull(),
    /** Learning language the set was generated in (ISO 639-1). */
    langCode: text("lang_code").notNull(),
    nativeLang: text("native_lang").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("wpr_user_preset_idx").on(t.userId, t.presetId, t.langCode)],
);

export type WordPickerRun = typeof wordPickerRuns.$inferSelect;

export const wordPickerItems = pgTable(
  "word_picker_items",
  {
    id: serial("id").primaryKey(),
    runId: integer("run_id")
      .references(() => wordPickerRuns.id, { onDelete: "cascade" })
      .notNull(),
    word: text("word").notNull(),
    nativeTranslation: text("native_translation").notNull(),
    emoji: varchar("emoji", { length: 16 }),
    /** 'word' | 'phrase' | 'idiom' | 'collocation' */
    itemType: text("item_type"),
    /** CEFR level: A1–C2 */
    level: varchar("level", { length: 8 }),
    /** Example sentence in the learning language, with its native translation. */
    exampleTarget: text("example_target"),
    exampleNative: text("example_native"),
    /** What the angle reveals about this item, in the learner's native language. */
    note: text("note"),
    sortOrder: integer("sort_order").notNull(),
    savedEntryId: integer("saved_entry_id").references(() => vocabularyEntries.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("wpi_run_sort_idx").on(t.runId, t.sortOrder)],
);

export type WordPickerItem = typeof wordPickerItems.$inferSelect;

// ─────────────────────────────────────────────
// Word packs — an author's saved words, localized so a lapsed learner can be won
// back with one in the language they study (Task 87)
// ─────────────────────────────────────────────
export const wordPacks = pgTable(
  "word_packs",
  {
    id: serial("id").primaryKey(),
    /** Stable key; a pack published from a dictionary is `dict-<dictionaryId>`. */
    slug: varchar("slug", { length: 64 }).notNull(),
    emoji: varchar("emoji", { length: 16 }).default("📦").notNull(),
    title: varchar("title", { length: 120 }).notNull(),
    /** Interface-language code → title. Partial by design; missing codes fall back to `title`. */
    titleI18n: jsonb("title_i18n").$type<Record<string, string>>().default({}).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    /** `set null`: deleting the author's dictionary must not take a pack users are receiving. */
    sourceDictionaryId: integer("source_dictionary_id").references(() => vocabularyDictionaries.id, {
      onDelete: "set null",
    }),
    createdByUserId: integer("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("wpk_slug_idx").on(t.slug)],
);

export type WordPackRow = typeof wordPacks.$inferSelect;

export const wordPackItems = pgTable(
  "word_pack_items",
  {
    id: serial("id").primaryKey(),
    packId: integer("pack_id")
      .references(() => wordPacks.id, { onDelete: "cascade" })
      .notNull(),
    /** The word as the author saved it, and its language (ISO 639-1). */
    sourceLang: text("source_lang").notNull(),
    sourceHeadword: text("source_headword").notNull(),
    /** CEFR level of the source word. */
    level: varchar("level", { length: 8 }).notNull(),
    emoji: varchar("emoji", { length: 16 }),
    /** Language code → the word in that language; a language with no real equivalent is absent. */
    headwords: jsonb("headwords").$type<Record<string, string>>().notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("wpki_pack_source_idx").on(t.packId, t.sourceLang, t.sourceHeadword)],
);

export type WordPackItemRow = typeof wordPackItems.$inferSelect;

// ─────────────────────────────────────────────
// Momentum — effort journal + per-user snapshot (Task 81)
// ─────────────────────────────────────────────

/** Append-only effort journal; pruned by `runTelemetryRetention` because it is audit, not truth. */
export const momentumEvents = pgTable(
  "momentum_events",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    kind: text("kind").$type<MomentumEventKind>().notNull(),
    /** Points after the daily cap is applied; 0 means capped out or a 'praise' token. */
    weight: integer("weight").default(0).notNull(),
    /** Written by the app from an injected clock; defaultNow() is only a fallback. */
    occurredAt: timestamp("occurred_at", { withTimezone: true }).defaultNow().notNull(),
    /** Idempotency unit: a deterministic key, never a computed counter. */
    dedupeKey: text("dedupe_key").notNull(),
  },
  (t) => [
    uniqueIndex("momentum_events_user_dedupe_idx").on(t.userId, t.dedupeKey),
    index("momentum_events_user_time_idx").on(t.userId, t.occurredAt),
    // The daily progress close and the backfill scan by kind and time across all users.
    index("momentum_events_kind_time_idx").on(t.kind, t.occurredAt),
  ],
);

/**
 * No longer read or written: the study-month gift it served was removed on 2026-12-25.
 * Kept for one release because the old image still writes it during a deploy; drop it in the next one.
 */
export const progressMonths = pgTable(
  "progress_months",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    /** "YYYY-MM" in `tz`. */
    month: varchar("month", { length: 7 }).notNull(),
    /** The timezone the month was closed in; a later timezone change never rewrites it. */
    tz: text("tz").notNull(),
    activeDays: integer("active_days").notNull(),
    matureGained: integer("mature_gained").notNull(),
    savedGained: integer("saved_gained").notNull(),
    counted: boolean("counted").notNull(),
    planDays: jsonb("plan_days").$type<{ free: number; plus: number; pro: number; trial: number }>().notNull(),
    /** 'backfill' rows were rebuilt from history after the fact and are approximate. */
    source: text("source").$type<"live" | "backfill">().notNull(),
    closedAt: timestamp("closed_at", { withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex("progress_months_user_month_idx").on(t.userId, t.month)],
);

/** Durable snapshot, one row per user; deliberately NOT pruned by retention. */
export const userMomentum = pgTable("user_momentum", {
  userId: integer("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .primaryKey(),
  /**
   * Momentum discounted to `scoredAt`; not comparable across rows without
   * re-discounting both to a common instant. doublePrecision, not real: a
   * backfill replay sums hundreds of terms.
   */
  score: doublePrecision("score").default(0).notNull(),
  scoredAt: timestamp("scored_at", { withTimezone: true }).defaultNow().notNull(),
  /** Last interaction as motivation sees it — not the same thing as users.lastInteractionAt. */
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  lastPraiseAt: timestamp("last_praise_at", { withTimezone: true }),
  lastRecoveryAt: timestamp("last_recovery_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─────────────────────────────────────────────
// Product events — funnel and feature-usage analytics
// ─────────────────────────────────────────────

/**
 * Append-only product-analytics journal, pruned by `runTelemetryRetention` at a
 * shorter horizon than the rest of the telemetry: a paywall tap is worth reading
 * for a few weeks, and the durable facts it leads to (the subscription, the
 * user's plan) live in their own tables and are never pruned.
 *
 * Two narrow columns rather than a jsonb payload — see the port for why.
 */
export const productEvents = pgTable(
  "product_events",
  {
    id: serial("id").primaryKey(),
    /** `set null`, matching the other telemetry tables: deleting a user must not rewrite past counts. */
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    event: varchar("event", { length: 64 }).$type<ProductEvent>().notNull(),
    /** Plan name, feature key, command or mode — whichever the event's vocabulary defines. */
    context: varchar("context", { length: 64 }),
    /** The user's plan when the event fired, not their plan today. */
    plan: varchar("plan", { length: 32 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    // Every admin aggregate is "this event, over this window", so the window
    // scan happens inside one event's slice rather than over the whole table.
    index("product_events_event_created_idx").on(t.event, t.createdAt),
    // Retention sweeps and per-user drilldowns.
    index("product_events_created_at_idx").on(t.createdAt),
    index("product_events_user_id_idx").on(t.userId),
  ],
);

export type ProductEventRow = typeof productEvents.$inferSelect;

// ─────────────────────────────────────────────
// Release announcements requested from the admin panel
// ─────────────────────────────────────────────
export const releaseAnnouncementJobStatusEnum = pgEnum("release_announcement_job_status", [
  "pending",
  "sending",
  "sent",
  "failed",
]);

/**
 * One announcement a human asked for. Releases go out several times a day, so
 * nothing is announced automatically — an editor picks the moment. The panel
 * holds no bot token by design (secrets are scoped per service), so a row here
 * is the request and the bot, the only service that talks to Telegram, claims
 * it, sends it and writes the outcome back.
 */
export const releaseAnnouncementJobs = pgTable(
  "release_announcement_jobs",
  {
    id: serial("id").primaryKey(),
    /** The notes as approved in the panel; an edit there never travels back into the repository. */
    notes: jsonb("notes").$type<{ id: string; texts: Record<string, string> }[]>().notNull(),
    audienceGroups: text("audience_groups").array().notNull(),
    status: releaseAnnouncementJobStatusEnum("status").default("pending").notNull(),
    /** Counts on success, the error on failure — what the panel shows about the run. */
    result: jsonb("result").$type<Record<string, string | number>>(),
    /** The requesting admin's email, kept as text so it survives that admin row being deleted. */
    createdBy: text("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  // The worker's only query is "oldest pending job".
  (t) => [index("release_announcement_jobs_status_idx").on(t.status, t.id)],
);

export type ReleaseAnnouncementJobRow = typeof releaseAnnouncementJobs.$inferSelect;
