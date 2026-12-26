/**
 * Notification module types.
 *
 * Defines public types for notification scheduling, delivery,
 * and word suggestion payloads.
 */
import type {
  CardsDeckCard,
  DictionaryContext,
  GeneratedExpression,
  GenerateObjectFn,
  NotificationType,
  NotificationUser,
} from "@polyglot/core";
import type { NotificationSchedule } from "./notification-schedule.js";

export type { NotificationType, NotificationUser };

/**
 * Injected send function — the notifications module never imports the bot.
 * Takes the neutral `userId` (Fable T24/A1); the channel adapter resolves the
 * external delivery id via the identity port before hitting the channel API.
 */
export type SendFn = (userId: number, payload: NotificationPayload) => Promise<void>;

/** Notification payload sent to the user. */
export interface NotificationPayload {
  /** The hour (0-23) at which this notification was scheduled in user's local time. */
  hour: number;
  /** The word on screen — the deck's first card when there is a deck. */
  word: SuggestedWord;
  /** Several cards to review from this one message (Task 86); absent for the single-word nudge. */
  deck?: CardsDeckCard[];
}

/**
 * Where a suggested word came from. Deliberately wider than
 * {@link NotificationType}: `preset` and `pack` are fallback sources the
 * scheduler picks, never delivery types a user can select in settings.
 */
export type WordSource = NotificationType | "preset" | "pack";

/** A word suggested in a notification, with translations per language. */
export interface SuggestedWord {
  original: string;
  /**
   * Citation form to display when the stored card has one (German "die Arbeit"
   * for the input "arbeit"). `original` stays the raw word the entry is keyed by;
   * without this the nudge said "arbeit" and the card behind its Reveal button
   * said "die Arbeit" — one message, two names for the same word.
   */
  headword?: string;
  emoji: string;
  /**
   * ISO 639-1 code of the language the word itself is in — the flag beside the
   * headword. Absent only when the source language cannot be resolved, which the
   * card renders as `🔤` rather than by dropping the flag: the compact card and
   * the card behind its Reveal button are the same message, so their headwords
   * must not differ.
   */
  sourceLang?: string;
  nativeMeaning?: string;
  translations: Record<string, string>; // lang code -> translation text
  /** Per-translation context (synonyms) for richer notification rendering. */
  translationDetails?: Record<string, TranslationBrief>;
  /** Where the word came from — dictionary, AI context, or a curated preset. */
  source?: WordSource;
  /** Wiktionary dictionary context for the suggested word (if available). */
  dictionaryContext?: DictionaryContext;
  /** Vocabulary entry ID (for reveal/delete actions in notifications). */
  entryId?: number;
  /** Present when `source` is `expressions`: meaning, source and example for the card. */
  expression?: GeneratedExpression;
}

/** Brief translation context for notification display. */
export interface TranslationBrief {
  synonyms: string[];
}

// ─────────────────────────────────────────────
// Vocabulary types (for pickDictionaryWord)
// ─────────────────────────────────────────────

/** A vocabulary entry with translations, as returned by getUserVocabulary. */
export interface VocabEntry {
  id: number;
  original: string;
  emoji: string | null;
  /** Language of `original`, resolved to a code by the caller's `getLangCode`. */
  sourceLangId?: number;
  /** Stored citation form of `original`, when the card saved one. */
  headword?: string | null;
  nativeMeaning?: string | null;
  createdAt: Date;
  /**
   * Task 70 — true when the entry was translated on a "translate as written"
   * override for an unrecognized word. Such entries are never suggested in
   * notifications/SRS picks.
   */
  unverified?: boolean;
  /**
   * Notification feedback grade. "hard" words are weighted up in picks, "easy"
   * words are held back until every hard/normal word is exhausted. Absent =
   * unrated, weighted as "normal".
   */
  difficulty?: "hard" | "normal" | "easy";
  translations: Array<{
    targetLangId: number;
    text: string;
    synonyms?: string[];
  }>;
}

// ─────────────────────────────────────────────
// Scheduler types
// ─────────────────────────────────────────────

/** Send function for re-engagement messages (plain text). Takes the neutral `userId`. */
export type ReEngagementSendFn = (userId: number, message: string) => Promise<void>;

// ─────────────────────────────────────────────
// Dependency injection
// ─────────────────────────────────────────────

/**
 * Dependencies required to pick a word from the user's dictionary.
 *
 * The AI/vocabulary lookups here are genuinely required — a service wired
 * without them can never suggest a word, so they are non-optional and enforced
 * at compile time rather than silently short-circuiting at runtime (Fable
 * T29/A16). Truly optional enhancements stay optional.
 */
export interface DictionaryWordPickerDeps {
  /** Get all vocabulary entries for a user. */
  getUserVocabulary: (userId: number) => Promise<VocabEntry[]>;

  /** Resolve language ID → language code. */
  getLangCode: (langId: number) => string | undefined;

  /**
   * Translate an entry that has no translations yet (lazy/JIT translation).
   * Called by pickDictionaryWord when it encounters a saved entry with 0
   * translations. Optional enhancement — when absent, such entries are skipped.
   */
  translateEntry?: (
    userId: number,
    entryId: number,
  ) => Promise<Array<{ targetLangId: number; text: string; synonyms?: string[] }> | null>;
}

/**
 * Dependencies required to generate a contextual notification sentence.
 *
 * `generateObject` is required (Fable T29/A16); `contextualModel` stays optional
 * because it is a config value that may be unset (feature disabled).
 */
export interface ContextualWordPickerDeps {
  /** Generate typed object via AI (for contextual notifications). */
  generateObject: GenerateObjectFn;

  /** AI model to use for contextual generation. When unset, contextual picks are skipped. */
  contextualModel?: string;
}

/** Dependencies for the expressions picker. */
export interface ExpressionPickerDeps {
  generateObject: GenerateObjectFn;
  /** When unset, expression picks are skipped and the scheduler falls back to words. */
  model?: string;
  /** Clock for the per-slot seed. */
  now?: () => Date;
}

/**
 * Dependencies for the curated-preset layer.
 *
 * The cache lookup is required — it is the free path and the reason the layer
 * is cheap. The JIT translation is optional: without it the layer simply covers
 * fewer (learning, native) pairs rather than failing.
 */
export interface PresetWordPickerDeps {
  /** A reviewed, pre-rendered card for this headword, or null when uncached. */
  findDemoCard: (
    sourceLang: string,
    nativeLang: string,
    headword: string,
  ) => Promise<{ emoji?: string; nativeMeaning?: string; translations: Record<string, string> } | null>;

  /** Translate a curated headword on demand when no reviewed card covers it. */
  translateHeadword?: (
    headword: string,
    sourceLang: string,
    nativeLang: string,
  ) => Promise<{ emoji?: string; nativeMeaning?: string; translations: Record<string, string> } | null>;
}

/**
 * Full notification service dependencies — the composition of the dictionary and
 * contextual picker deps. Keeps the adapter independent of concrete
 * implementations.
 */
export type NotificationServiceDeps = DictionaryWordPickerDeps & ContextualWordPickerDeps;

/**
 * Dependencies injected into the scheduler.
 * Separates scheduling concerns from word-picking concerns.
 */
export interface SchedulerDeps {
  /**
   * Pick a curated preset word for a user whose dictionary cannot supply one.
   * Returning null means this layer has nothing either, and the scheduler falls
   * through to the empty-dictionary prompt.
   */
  pickPresetWord: (
    user: { userId: number; nativeLang: string; learningLangs: string[] },
    recentWords?: string[],
  ) => Promise<SuggestedWord | null>;

  /**
   * A word from an editor's pack (Task 87) the user has not been sent before.
   * Null when no pack has one in a language they study — the pack layer never
   * recycles, so the other layers take over.
   */
  pickPackWord: (
    user: { userId: number; nativeLang: string; learningLangs: string[] },
    sentWords: string[],
  ) => Promise<SuggestedWord | null>;

  /**
   * The single most recently notified word, regardless of age. The rolling
   * de-dup window already covers the common case; this closes the gap where a
   * user with one dictionary word would otherwise receive it twice running
   * once the window rolls over.
   */
  getLastSentWord: (userId: number) => Promise<string | null>;

  /** Get users eligible for notification at the given UTC hour/minute. */
  getUsersForWindow: (hour: number, minute?: number) => Promise<NotificationUser[]>;

  /** Lapsed subscribers whose next re-engagement ping is due. */
  getUsersForReEngagement: (utcHour: number, utcMinute: number) => Promise<NotificationUser[]>;

  /** Stamp a re-engagement ping so the cap and the spacing interval both advance. */
  recordReEngagement: (userId: number) => Promise<void>;

  /**
   * Unsubscribe a user. Reserved for a permanent delivery failure — the user
   * blocked the bot — and deliberately NOT used for inactivity: going quiet is a
   * lapse episode, not an unsubscribe.
   */
  disableNotifications: (userId: number) => Promise<void>;

  /**
   * Get words sent to a user since the given instant, newest first (rolling
   * de-dup window).
   */
  getSentWordsSince: (userId: number, since: Date) => Promise<string[]>;

  /**
   * The same, narrowed to one source, newest first. The preset layer reads its
   * own history over a far longer horizon than the dictionary lane, and neither
   * pool may shrink the other.
   */
  getSentWordsFromSourceSince: (userId: number, source: string, since: Date) => Promise<string[]>;

  /** Record a sent word in history. */
  recordSentWord: (userId: number, original: string, source: string) => Promise<void>;

  /** Pick a word from user's dictionary (SRS review). */
  pickDictionaryWord: (userId: number, recentWords?: string[]) => Promise<SuggestedWord | null>;

  /**
   * The cards one notification offers a user who asked for several: due first,
   * then practice-ahead, one per entry, unsent words before sent ones (`history`,
   * newest first, stalest sent first), never the last-sent word, at most `size`.
   * Empty means the single-word layers take over.
   */
  pickReviewDeck: (userId: number, size: number, history: string[]) => Promise<CardsDeckCard[]>;

  /** Generate a contextual sentence with translations (for 'contextual' type). */
  pickContextualWord: (
    userId: number,
    context: string,
    langs: { nativeLang: string; learningLangs: string[] },
    recentWords?: string[],
  ) => Promise<SuggestedWord | null>;

  /** Generate an idiom, quote or reference (for 'expressions' type). Null = fall back to words. */
  pickExpression: (
    user: { userId: number; nativeLang: string; learningLangs: string[] },
    recentWords?: string[],
  ) => Promise<SuggestedWord | null>;

  /**
   * Call a learner on the Ascent to today's plan in place of a word, once a day. False when there is nothing to call
   * them to: a word goes out as usual. Optional: absent where there is no site to open.
   */
  sendStudyCall?: (userId: number) => Promise<boolean>;

  /** Send a prompt when user has no dictionary words at notification time. Takes the neutral `userId`. */
  sendDictionaryEmptyPrompt: (userId: number, lang: string) => Promise<void>;

  /** Get i18n text. */
  t: (key: string, lang: string, params?: Record<string, string>) => string;

  /**
   * Classify a send error as a permanent "user blocked the bot" failure
   * (Telegram 403). When it returns true the scheduler stops retrying and
   * disables that user's notifications instead of retrying forever. Optional;
   * defaults to treating every error as transient (retryable). Fable T14.
   */
  isUserBlocked?: (err: unknown) => boolean;
  /**
   * Sweep expired subscriptions (verify renewal, extend or downgrade). Optional —
   * runs in the daily 00:00 UTC tick when provided. Returns per-run counts.
   */
  processSubscriptionRenewals?: () => Promise<{ renewed: number; expired: number }>;

  /** Says from memory whether a tick has anyone to serve, so an empty one leaves Neon asleep. */
  schedule: NotificationSchedule;

  /**
   * Other sweeps that need the database now and then. They run only on ticks that woke it anyway:
   * a timer of their own would add at least five billed minutes per run.
   */
  whileDatabaseAwake?: () => Promise<void>;

  /**
   * Injectable UTC clock for the batch window. Defaults to `Temporal.Now`.
   *
   * This seam exists because **`vi.setSystemTime` cannot control which window a
   * batch believes it is in**: `vi.useFakeTimers({ toFake: ["Date"] })` patches
   * `Date` only, and both `runNotificationBatch` and `getLocalMinutes` read
   * `Temporal.Now`, which is unaffected (verified by probe on Node v26). Without
   * an injected clock a delivery test would pass or fail according to the wall
   * clock hour it happens to run at. Do not delete this in favour of fake timers.
   *
   * Note it does NOT make DST deterministic — `{hour, minute}` discards the date,
   * and `getLocalMinutes` deliberately resolves the offset against *today*. Assert
   * DST/offset cases against `getUsersForWindow(h, m)` directly, not through the batch.
   */
  now?: () => { hour: number; minute: number };
}
