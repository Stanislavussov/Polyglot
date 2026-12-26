/**
 * Notification Scheduler — cron-based, timezone-aware delivery.
 *
 * Rules:
 * 1. Single cron job for all users — no job per user
 * 2. On send error — log and continue, never stop the scheduler
 * 3. Receives sendFn via injection — never imports bot
 * 4. Timezone and time slot constants come from DB (injected via deps)
 * 5. Uses core's getLogger() — logger injected at composition root
 */

import {
  type CardsDeckCard,
  getLogger,
  getTraceContext,
  isReEngagementSlot,
  logEvent,
  newTraceId,
  runWithTrace,
} from "@polyglot/core";
import cron from "node-cron";
import { logNotificationSent } from "./log.js";
import type {
  NotificationPayload,
  NotificationType,
  NotificationUser,
  ReEngagementSendFn,
  SchedulerDeps,
  SendFn,
  SuggestedWord,
} from "./types.js";

/** Internal state for the running cron task. */
let cronTask: cron.ScheduledTask | null = null;

const MAX_RETRIES = 3;
const RETRY_DELAYS_MS = [1000, 2000, 4000];

/** Rolling window for de-dup: don't repeat a word sent within the last 24h. */
const DEDUP_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * How far back the *preset* de-dup looks, independently of the dictionary one.
 *
 * The two pools need opposite windows. A dictionary of five words has to keep
 * cycling, so its window must stay short. The preset pool is fixed and large
 * (sixty curated headwords per learning language), so at one notification a day
 * a 24-hour window remembers a single send — and that is what made the fallback
 * look like a three-word loop in the logs: everything older had aged out, so the
 * picker's first candidate came back around immediately.
 *
 * Ninety days is the longest window actually backed by data: `notification_history`
 * is pruned at `DEFAULT_RETENTION_DAYS` (90) in @polyglot/adapter-db, so asking
 * for more would quietly return the same rows and read as a wider guarantee than
 * it is.
 */
const PRESET_DEDUP_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;
const DECK_HISTORY_WINDOW_MS = PRESET_DEDUP_WINDOW_MS;

async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries: number,
  baseDelayMs: number,
  label: string,
): Promise<T> {
  const logger = getLogger();
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries) {
        const delay = baseDelayMs * 2 ** (attempt - 1);
        logger.warn({ err, attempt, maxRetries, delayMs: delay, label }, `Retrying ${label} after error`);
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
  throw lastErr;
}

async function sendWithRetry(
  send: () => Promise<void>,
  userId: number,
  isPermanent?: (err: unknown) => boolean,
): Promise<void> {
  const logger = getLogger();
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      await send();
      return;
    } catch (err) {
      // A permanent failure (e.g. the user blocked the bot, Telegram 403) will
      // never succeed — stop immediately instead of burning retries on it.
      if (isPermanent?.(err)) {
        throw err;
      }
      if (attempt < MAX_RETRIES - 1) {
        logger.warn({ err, userId, attempt: attempt + 1 }, "Send failed — retrying after delay");
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
      } else {
        throw err;
      }
    }
  }
}

/** Picks the suggested word for a user of a given notification type. */
type WordPicker = (user: NotificationUser, deps: SchedulerDeps, recentWords: string[]) => Promise<SuggestedWord | null>;

const pickFromDictionary: WordPicker = (user, deps, recentWords) => deps.pickDictionaryWord(user.userId, recentWords);

/**
 * Registry mapping each notification type to its word picker. Adding a new
 * notification type is a matter of registering an entry here — the `Record`
 * over the closed {@link NotificationType} union makes TypeScript flag a missing
 * picker at compile time, so no `switch` needs editing (Fable T29/A19).
 */
const WORD_PICKERS: Record<NotificationType, WordPicker> = {
  srs: pickFromDictionary,
  suggested: pickFromDictionary,
  contextual: (user, deps, recentWords) =>
    user.notificationContext
      ? deps.pickContextualWord(
          user.userId,
          user.notificationContext,
          { nativeLang: user.nativeLang, learningLangs: user.learningLangs },
          recentWords,
        )
      : deps.pickDictionaryWord(user.userId, recentWords),
  expressions: async (user, deps, recentWords) =>
    (await deps.pickExpression(
      { userId: user.userId, nativeLang: user.nativeLang, learningLangs: user.learningLangs },
      recentWords,
    )) ?? deps.pickDictionaryWord(user.userId, recentWords),
};

/**
 * Choose what to send, in layers.
 *
 * 1. the user's own vocabulary — always the most relevant thing we have;
 * 2. a word from an editor's pack, then a curated hook word, when the dictionary
 *    is empty or every word in it has already been sent inside the de-dup window;
 * 3. nothing, and the caller shows the empty-dictionary prompt.
 *
 * `recentWords` carries the rolling de-dup window plus the single last-sent
 * word, so no layer can repeat the previous notification even when the window
 * has rolled over — the failure a one-word dictionary would otherwise hit
 * every single time.
 */
async function pickWordForUser(
  user: NotificationUser,
  deps: SchedulerDeps,
  recentWords: string[],
): Promise<SuggestedWord | null> {
  const picker = WORD_PICKERS[user.notificationType] ?? pickFromDictionary;
  const fromDictionary = await picker(user, deps, recentWords);
  if (fromDictionary) return fromDictionary;

  logEvent("notification.dictionary_exhausted", { recentWordCount: recentWords.length });

  const langs = { userId: user.userId, nativeLang: user.nativeLang, learningLangs: user.learningLangs };
  const packHistory = await deps
    .getSentWordsFromSourceSince(user.userId, "pack", new Date(Date.now() - PRESET_DEDUP_WINDOW_MS))
    .catch(() => []);
  const fromPack = await deps.pickPackWord(langs, dedupe([...recentWords, ...packHistory]));
  if (fromPack) return fromPack;

  // Queried only on this path, so the common case — the dictionary had a word —
  // still costs one history read per user per tick.
  const presetHistory = await deps
    .getSentWordsFromSourceSince(user.userId, "preset", new Date(Date.now() - PRESET_DEDUP_WINDOW_MS))
    .catch(() => []);

  return deps.pickPresetWord(
    { userId: user.userId, nativeLang: user.nativeLang, learningLangs: user.learningLangs },
    // Newest first, which is the order the picker ranks staleness on. The
    // dictionary window goes first: it holds the last-sent word, and nothing may
    // arrive twice running whichever pool it came from.
    dedupe([...recentWords, ...presetHistory]),
  );
}

/**
 * Every dictionary notification is a card deck, one card or several (Task 86). A
 * contextual or expressions subscriber asked for AI content instead, and a deck
 * would silently replace it.
 */
function wantsReviewDeck(user: NotificationUser): boolean {
  return user.notificationType !== "contextual" && user.notificationType !== "expressions";
}

/**
 * The user's deck, or none. A failing
 * deck read must not cost the user their notification, so it degrades to the
 * single-word layers rather than to an error.
 */
async function pickDeckForUser(
  user: NotificationUser,
  deps: SchedulerDeps,
  recentWords: string[],
): Promise<CardsDeckCard[]> {
  try {
    return await deps.pickReviewDeck(user.userId, Math.max(1, user.notificationBatchSize), recentWords);
  } catch (err) {
    getLogger().error({ err, userId: user.userId }, "Failed to pick a review deck — falling back to one word");
    return [];
  }
}

/**
 * What the deck ranks against: every word sent inside the long window, newest first.
 * A 24 h memory let the same due words lead every deck for days (the SRS order only
 * moves when a word is graded), so the deck remembers as long as the preset layer does.
 */
async function deckHistory(user: NotificationUser, deps: SchedulerDeps, lastSent: string | null): Promise<string[]> {
  const since = new Date(Date.now() - DECK_HISTORY_WINDOW_MS);
  const words = await deps.getSentWordsSince(user.userId, since).catch(() => []);
  return lastSent ? dedupe([lastSent, ...words]) : words;
}

/** A plan that cannot be read costs nobody their word: the ordinary notification goes instead. */
async function planReminder(user: NotificationUser, deps: SchedulerDeps): Promise<(() => Promise<void>) | null> {
  try {
    return (await deps.pickPlanReminder?.(user)) ?? null;
  } catch (err) {
    getLogger().error({ err, userId: user.userId }, "Failed to read the plan of the day — sending a word");
    return null;
  }
}

/** The deck's first card as the word the history and the logs know a notification by. */
function deckLeadWord(card: CardsDeckCard): SuggestedWord {
  const headword = card.sourceUsage?.headword?.trim();
  return {
    original: card.original,
    ...(headword ? { headword } : {}),
    emoji: card.emoji ?? "📖",
    translations: {},
    source: "srs",
    entryId: card.entryId,
  };
}

function dedupe(words: readonly string[]): string[] {
  return [...new Set(words)];
}

/**
 * Build a notification payload for the given user and word.
 *
 * Carries data only. Rendering — including the language order the card is shown
 * in — belongs to the channel adapter, which derives it from the user's settings
 * at send time; see `apps/bot/src/notifications/notification.formatter.ts`.
 */
export function buildNotificationPayload(user: NotificationUser, word: SuggestedWord): NotificationPayload {
  // Eligible users have a valid timezone (invalid ones are filtered in getUsersForWindow);
  // derive the send hour from the current local time since there's no single configured time.
  let hour = 8;
  try {
    hour = Temporal.Now.zonedDateTimeISO(user.timezone).hour;
  } catch {
    // invalid timezone — keep default
  }

  return { hour, word };
}

/**
 * Process one hourly tick: find eligible users, pick words, send notifications.
 */
/**
 * Public seat for one tick. Opens the batch trace so every record the tick
 * emits — the user query, each delivery, the summary — is correlated, exactly
 * as a Telegram update is. Without this, a background failure has no thread to
 * pull: the scheduler runs with no ambient identity at all.
 */
export async function checkAndSend(sendFn: SendFn, deps: SchedulerDeps): Promise<{ sent: number; errors: number }> {
  return runWithTrace({ traceId: newTraceId(), source: "cron", jobName: "notifications" }, () =>
    runNotificationBatch(sendFn, deps),
  );
}

async function runNotificationBatch(sendFn: SendFn, deps: SchedulerDeps): Promise<{ sent: number; errors: number }> {
  const logger = getLogger();
  const batchTraceId = getTraceContext()?.traceId;
  // The single default for the injected batch clock (deps.now). Tests own a
  // dedicated UTC slot through this seam; see SchedulerDeps.now for why
  // vi.setSystemTime cannot do the job. There is deliberately no second
  // fallback anywhere else — startScheduler's own Temporal.Now read is the cron
  // callback's, not this one's, and must not be threaded through deps.
  const now = deps.now?.() ?? Temporal.Now.zonedDateTimeISO("UTC");
  const utcHour = now.hour;
  const utcMinute = now.minute;
  let sent = 0;
  let errors = 0;

  // Step 1: Get users whose local time matches their preferred notification window
  let users: NotificationUser[];
  try {
    users = await retryWithBackoff(() => deps.getUsersForWindow(utcHour, utcMinute), 3, 1000, "getUsersForWindow");
    logger.info({ utcHour, utcMinute, userCount: users.length }, "Users fetched for notification window");
    if (users.length > 0) {
      for (const u of users) {
        logger.info(
          {
            userId: u.userId,
            timezone: u.timezone,
            notificationTimes: u.notificationTimes,
            notificationEnabled: u.notificationEnabled,
          },
          "Eligible user details",
        );
      }
    }
  } catch (err) {
    logger.error({ err, utcHour, utcMinute }, "Failed to query users for notification window after retries");
    return { sent: 0, errors: 1 };
  }

  if (users.length === 0) {
    logger.info({ utcHour, utcMinute }, "No users eligible for notification at this time");
    return { sent: 0, errors: 0 };
  }

  logger.info({ utcHour, utcMinute, userCount: users.length }, "Processing notification batch");

  // Step 2: For each user, pick a word and send. Each delivery gets its own
  // trace linked to the batch, so one user's failed notification is followable
  // end to end without wading through the whole tick.
  for (const user of users) {
    const outcome = await runWithTrace(
      {
        traceId: newTraceId(),
        source: "cron",
        jobName: "notifications",
        feature: "notifications",
        userId: user.userId,
        ...(batchTraceId !== undefined && { parentTraceId: batchTraceId }),
      },
      async (): Promise<"sent" | "error" | "skipped"> => {
        try {
          logger.info({ userId: user.userId }, "Processing user");
          const remind = await planReminder(user, deps);
          if (remind) {
            await sendWithRetry(remind, user.userId, deps.isUserBlocked);
            logEvent("notification.sent", { userId: user.userId, type: "plan" });
            return "sent";
          }
          const since = new Date(Date.now() - DEDUP_WINDOW_MS);
          const windowWords = await retryWithBackoff(
            () => deps.getSentWordsSince(user.userId, since),
            2,
            500,
            "getSentWordsSince",
          );
          // Age-independent: guarantees "never the same word twice running"
          // even after the previous send has aged out of the rolling window —
          // the case a one-word dictionary would otherwise hit every time.
          // Prepended, not appended: the pickers read this list as newest first
          // and rank staleness by position, so the latest word must lead it.
          const lastSent = await deps.getLastSentWord(user.userId).catch(() => null);
          const recentWords = lastSent ? dedupe([lastSent, ...windowWords]) : windowWords;
          const deck = wantsReviewDeck(user)
            ? await pickDeckForUser(user, deps, await deckHistory(user, deps, lastSent))
            : [];
          const word = deck.length > 0 ? deckLeadWord(deck[0]!) : await pickWordForUser(user, deps, recentWords);
          if (!word) {
            logger.info({ userId: user.userId }, "No word picked — sending empty dictionary prompt");
            await deps.sendDictionaryEmptyPrompt(user.userId, user.interfaceLang);
            return "skipped";
          }

          logger.info(
            { userId: user.userId, word: word.original, deckSize: deck.length },
            "Word picked, sending notification",
          );
          const payload = buildNotificationPayload(user, word);
          await sendWithRetry(
            () => sendFn(user.userId, deck.length > 0 ? { ...payload, deck } : payload),
            user.userId,
            deps.isUserBlocked,
          );

          // Every card of a deck counts as sent: the next slot must not open on a word
          // this message already carried, whether or not the reader got that far.
          // Lead card written last: `getLastSentWord` must name the word the reader saw.
          const sentWords = deck.length > 0 ? deck.map((card) => card.original).reverse() : [word.original];
          for (const original of sentWords) {
            await retryWithBackoff(
              () => deps.recordSentWord(user.userId, original, word.source ?? "suggested"),
              2,
              500,
              "recordSentWord",
            );
          }
          logNotificationSent({
            userId: user.userId,
            type: word.source ?? "suggested",
          });

          return "sent";
        } catch (err) {
          // The user blocked the bot (403): stop mailing them forever — disable
          // their notifications instead of logging an error every batch (T14).
          if (deps.isUserBlocked?.(err)) {
            logger.warn({ userId: user.userId }, "User blocked the bot — disabling notifications");
            try {
              await deps.disableNotifications(user.userId);
            } catch (disableErr) {
              logger.error(
                { err: disableErr, userId: user.userId },
                "Failed to disable notifications for blocked user",
              );
            }
          } else {
            // Rule: log and continue — never stop the scheduler
            logger.error({ err, userId: user.userId }, "Failed to send notification — continuing");
          }
          return "error";
        }
      },
    );
    if (outcome === "sent") sent++;
    else if (outcome === "error") errors++;
  }

  logger.info({ utcHour, utcMinute, sent, errors }, "Notification batch complete");
  return { sent, errors };
}

/**
 * How far back the lapse de-dup looks.
 *
 * The daily lane's 24-hour window is meaningless at a five-day cadence — every
 * previous card has aged out of it by the time the next one is due, so the
 * picker would hand out the same few headwords forever. This asked for a year
 * until the window was made honest: `notification_history` is pruned at
 * `DEFAULT_RETENTION_DAYS` in @polyglot/adapter-db, so a year-long query
 * returned ninety days of rows and read as a guarantee it never gave.
 */
const LAPSE_DEDUP_WINDOW_MS = PRESET_DEDUP_WINDOW_MS;

/**
 * Pick the word a lapsed subscriber gets: a pack word they have not seen, then
 * their own vocabulary, then the curated presets.
 *
 * Deliberately NOT `pickWordForUser`: that one honours `notificationType`, and
 * the `contextual` branch bills an AI generation per card. Spending that every
 * five days, indefinitely, on someone who may never return is not worth it —
 * the preset layer is served from the reviewed demo-card cache and costs
 * nothing. What a lapsed user needs is an interesting word, not their configured
 * flavour of one.
 *
 * The cycle restart lives in the picker, not here: once history covers every
 * curated candidate it serves the stalest one rather than giving up, so a user
 * who has been away that long cannot go silent at exactly the wrong moment.
 */
async function pickLapsedWord(
  user: NotificationUser,
  deps: SchedulerDeps,
  seenWords: string[],
  lastSent: string | null,
): Promise<SuggestedWord | null> {
  const presetUser = { userId: user.userId, nativeLang: user.nativeLang, learningLangs: user.learningLangs };

  // A pack word leads: this card exists to surprise someone who stopped coming,
  // and their own dictionary is the thing that did not hold them.
  const fromPack = await deps.pickPackWord(presetUser, seenWords);
  if (fromPack) return fromPack;

  const fromDictionary = await deps.pickDictionaryWord(user.userId, seenWords);
  if (fromDictionary) return fromDictionary;

  // Newest first — the picker ranks staleness by position in this list.
  return deps.pickPresetWord(presetUser, lastSent ? dedupe([lastSent, ...seenWords]) : seenWords);
}

/**
 * Re-engagement sweep for lapsed users.
 *
 * A lapse changes what the bot sends, not whether it sends. Past the inactivity
 * threshold the per-slot cards stop and the user drops to one word per
 * re-engagement interval — a real card, not a text nudge, because a
 * curated word is the thing they subscribed to and the thing most likely to be
 * worth opening. It continues for as long as they stay away.
 *
 * Two designs were tried and discarded here, both worth not re-inventing. The
 * sweep first answered inactivity by switching `notification_enabled` off — but
 * that flag is a predicate of its own candidate query, so re-engagement fired
 * once per account and then selected nobody, forever. It then sent four plain-text
 * nudges and went quiet, which reached the people with an empty dictionary with
 * nothing but nagging, when the curated preset set exists precisely for them.
 */
export async function processLapsedUsers(
  sendFn: SendFn,
  reEngagementSendFn: ReEngagementSendFn,
  deps: SchedulerDeps,
): Promise<{ processed: number; errors: number }> {
  return runWithTrace({ traceId: newTraceId(), source: "cron", jobName: "re_engagement" }, () =>
    runLapsedUserSweep(sendFn, reEngagementSendFn, deps),
  );
}

async function runLapsedUserSweep(
  sendFn: SendFn,
  reEngagementSendFn: ReEngagementSendFn,
  deps: SchedulerDeps,
): Promise<{ processed: number; errors: number }> {
  const logger = getLogger();
  const batchTraceId = getTraceContext()?.traceId;
  let processed = 0;
  let errors = 0;

  let lapsedUsers: NotificationUser[];
  try {
    const now = deps.now?.() ?? Temporal.Now.zonedDateTimeISO("UTC");
    lapsedUsers = await deps.getUsersForReEngagement(now.hour, now.minute);
  } catch (err) {
    logger.error({ err }, "Failed to query lapsed users for re-engagement");
    return { processed: 0, errors: 1 };
  }

  if (lapsedUsers.length === 0) {
    return { processed: 0, errors: 0 };
  }

  logger.info({ count: lapsedUsers.length }, "Processing lapsed users for re-engagement");

  for (const user of lapsedUsers) {
    const ok = await runWithTrace(
      {
        traceId: newTraceId(),
        source: "cron",
        jobName: "re_engagement",
        userId: user.userId,
        ...(batchTraceId !== undefined && { parentTraceId: batchTraceId }),
      },
      async (): Promise<boolean> => {
        const cardNumber = user.reengagementCount + 1;
        try {
          const since = new Date(Date.now() - LAPSE_DEDUP_WINDOW_MS);
          const seenWords = await deps.getSentWordsSince(user.userId, since).catch(() => []);
          const lastSent = await deps.getLastSentWord(user.userId).catch(() => null);
          const word = await pickLapsedWord(user, deps, seenWords, lastSent);

          if (word) {
            await sendWithRetry(
              () => sendFn(user.userId, buildNotificationPayload(user, word)),
              user.userId,
              deps.isUserBlocked,
            );
            await deps
              .recordSentWord(user.userId, word.original, word.source ?? "preset")
              .catch((err: unknown) =>
                logger.warn({ err, userId: user.userId }, "Failed to record re-engagement word"),
              );
            logNotificationSent({ userId: user.userId, type: word.source ?? "preset" });
          } else {
            // Every source came up empty — the user studies only languages with
            // no curated set. A plain invitation still beats silence.
            logEvent("notification.lapse.no_word", {}, "warn");
            await reEngagementSendFn(user.userId, deps.t("notifReEngagement", user.interfaceLang));
          }

          await deps.recordReEngagement(user.userId);
          logger.info(
            { userId: user.userId, cardNumber, word: word?.original ?? null, source: word?.source ?? null },
            "Sent re-engagement card",
          );
          return true;
        } catch (err) {
          // A blocked bot is permanent, and a lapsed user is exactly who is most
          // likely to have blocked it. Without this the cadence has no end
          // condition at all, so a blocked chat would be retried every five days
          // for as long as the row exists.
          if (deps.isUserBlocked?.(err)) {
            logger.warn({ userId: user.userId }, "Lapsed user blocked the bot — disabling notifications");
            try {
              await deps.disableNotifications(user.userId);
            } catch (disableErr) {
              logger.error(
                { err: disableErr, userId: user.userId },
                "Failed to disable notifications for blocked user",
              );
            }
          } else {
            logger.error({ err, userId: user.userId, cardNumber }, "Failed to send re-engagement card — continuing");
          }
          return false;
        }
      },
    );
    if (ok) processed++;
    else errors++;
  }

  return { processed, errors };
}

/**
 * Start the notification scheduler.
 *
 * Ticks every half hour, but touches the database only when `deps.schedule` says someone is due (or
 * on the daily and re-engagement ticks). A tick with work:
 * 1. Queries users whose local time matches their notification window
 * 2. Picks a word (SRS/suggested) based on user preference
 * 3. Sends the notification via sendFn
 *
 * Also sends lapsed subscribers their re-engagement card on every tick, at the
 * 07:00 UTC for everyone (daytime across the audience), paced by the lapse policy.
 *
 * @param sendFn — injected send function (from bot)
 * @param reEngagementSendFn — send function for plain text re-engagement messages
 * @param deps — scheduler dependencies (repos, pickers, i18n)
 */
export function startScheduler(sendFn: SendFn, reEngagementSendFn: ReEngagementSendFn, deps: SchedulerDeps): void {
  const logger = getLogger();
  if (cronTask) {
    logger.warn({}, "Scheduler already running — ignoring duplicate startScheduler call");
    return;
  }

  logger.info({}, "Starting notification scheduler (*/30 * * * *)");

  cronTask = cron.schedule("*/30 * * * *", async () => {
    const now = Temporal.Now.zonedDateTimeISO("UTC");
    logger.info({ utcHour: now.hour, utcMinute: now.minute }, "Scheduler tick");
    try {
      const daily = now.hour === 0 && now.minute === 0;
      // Once a day the copy is read afresh, which bounds the damage of a lost signal or a hand edit.
      if (daily) deps.schedule.invalidate();
      if (!daily && !isReEngagementSlot(now.hour, now.minute)) {
        if (!(await deps.schedule.isAnyoneDue(now.hour, now.minute))) return;
      }

      await checkAndSend(sendFn, deps);
      await processLapsedUsers(sendFn, reEngagementSendFn, deps);
      if (daily) {
        // Sweep expired subscriptions (renew or downgrade) in the same daily tick.
        if (deps.processSubscriptionRenewals) {
          const result = await deps.processSubscriptionRenewals();
          logger.info(result, "Processed subscription renewals");
        }
      }

      await deps.whileDatabaseAwake?.();
    } catch (err) {
      // Catch-all safety net — cron must never crash
      logger.error({ err }, "Unhandled error in scheduler tick");
    }
  });
}

/**
 * Stop the notification scheduler gracefully.
 */
export function stopScheduler(): void {
  const logger = getLogger();
  if (cronTask) {
    cronTask.stop();
    cronTask = null;
    logger.info({}, "Notification scheduler stopped");
  }
}
