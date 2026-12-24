/**
 * Telemetry retention (Fable T25/E5).
 *
 * None of the append-only telemetry/log tables had any retention horizon, so
 * they grew forever. This service deletes rows older than a configurable horizon
 * (default 90 days) from every pure-telemetry table, including the PII-bearing
 * text columns (`translation_requests.original`, `dictionary_lookup_logs.lookup_input`).
 * `product_events` is the one exception to the shared horizon — see
 * {@link PRODUCT_EVENT_RETENTION_DAYS}.
 *
 * `word_review_log` is not here: it is the learner's own record of answers and mistakes, not telemetry.
 *
 * It runs as a periodic DELETE rather than partitioning because the schema is
 * driven by drizzle-kit, which cannot generate `PARTITION BY`, and hand-editing
 * migrations / raw SQL is forbidden in this repo.
 *
 * The cutoff is derived from `Date.now()` (a UTC instant) and compared against
 * `timestamptz` columns, so the horizon does not depend on the container/process
 * timezone.
 */
import { MOMENTUM_CLAIM_KINDS, PRACTICE_EVENTS } from "@polyglot/core";
import { and, eq, lt, notInArray, or } from "drizzle-orm";
import { getDb } from "./connection.js";
import {
  aiRequestLatencies,
  botSessions,
  dictionaryLookupLogs,
  languageDetectionEvents,
  mentorMessages,
  momentumEvents,
  notificationDeliveries,
  notificationHistory,
  productEvents,
  quickDetails,
  quickTranslations,
  translationRequests,
  translationRequestTimings,
  userDailyRequestCounts,
} from "./schema.js";

/** Default retention horizon in days. Overridable per call / via env at the caller. */
export const DEFAULT_RETENTION_DAYS = 90;

/**
 * Product events get a shorter horizon than the rest of the telemetry. They are
 * the highest-volume table here (one row per command, tap and gate) and the
 * shortest-lived in value: a month of funnel is a decision, a quarter of it is
 * storage. Nothing durable is lost — the purchase a funnel ends in lives in
 * `subscriptions`, which retention never touches. Clamped to the caller's
 * horizon so a deliberately shorter sweep still wins.
 */
export const PRODUCT_EVENT_RETENTION_DAYS = 30;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Rows deleted per table, keyed by table name. */
export type RetentionResult = Record<string, number>;

/**
 * Delete telemetry rows older than `retentionDays` from every log table.
 *
 * @param retentionDays horizon in days; rows with a timestamp strictly older than
 *   `now - retentionDays` are removed. Fresh rows are always kept.
 * @returns the number of rows deleted from each table.
 */
export async function runTelemetryRetention(retentionDays = DEFAULT_RETENTION_DAYS): Promise<RetentionResult> {
  const db = getDb();
  const cutoff = new Date(Date.now() - retentionDays * MS_PER_DAY);
  const cutoffDay = cutoff.toISOString().slice(0, 10);
  const productCutoff = new Date(Date.now() - Math.min(retentionDays, PRODUCT_EVENT_RETENTION_DAYS) * MS_PER_DAY);

  const [
    dictionaryLookupLogsDeleted,
    translationRequestsDeleted,
    translationRequestTimingsDeleted,
    aiRequestLatenciesDeleted,
    languageDetectionEventsDeleted,
    notificationHistoryDeleted,
    momentumEventsDeleted,
    botSessionsDeleted,
    userDailyRequestCountsDeleted,
    mentorMessagesDeleted,
    productEventsDeleted,
    notificationDeliveriesDeleted,
    quickTranslationsDeleted,
    quickDetailsDeleted,
  ] = await Promise.all([
    db
      .delete(dictionaryLookupLogs)
      .where(lt(dictionaryLookupLogs.createdAt, cutoff))
      .returning({ id: dictionaryLookupLogs.id }),
    // translation_request_target_langs is cleaned up via ON DELETE CASCADE.
    db.delete(translationRequests).where(lt(translationRequests.createdAt, cutoff)).returning({
      id: translationRequests.id,
    }),
    db
      .delete(translationRequestTimings)
      .where(lt(translationRequestTimings.createdAt, cutoff))
      .returning({ id: translationRequestTimings.id }),
    db
      .delete(aiRequestLatencies)
      .where(lt(aiRequestLatencies.createdAt, cutoff))
      .returning({ id: aiRequestLatencies.id }),
    db
      .delete(languageDetectionEvents)
      .where(lt(languageDetectionEvents.createdAt, cutoff))
      .returning({ id: languageDetectionEvents.id }),
    db.delete(notificationHistory).where(lt(notificationHistory.sentAt, cutoff)).returning({
      id: notificationHistory.id,
    }),
    // The `user_momentum` snapshot is deliberately never pruned: it is the durable
    // score, while this journal is only its audit trail. Weightless claim tokens
    // are kept too: pruning `praise:<kind>` / `mature:<id>` would re-arm a
    // once-ever praise or re-credit a matured word after 90 days.
    db
      .delete(momentumEvents)
      .where(and(lt(momentumEvents.occurredAt, cutoff), notInArray(momentumEvents.kind, MOMENTUM_CLAIM_KINDS)))
      .returning({ id: momentumEvents.id }),
    // Stale grammY sessions: an active chat re-touches `updated_at` on every turn,
    // so only long-abandoned sessions fall past the horizon.
    db.delete(botSessions).where(lt(botSessions.updatedAt, cutoff)).returning({ key: botSessions.key }),
    db
      .delete(userDailyRequestCounts)
      .where(lt(userDailyRequestCounts.day, cutoffDay))
      .returning({ userId: userDailyRequestCounts.userId }),
    // Mentor threads age out with the same horizon as bot_sessions, so a thread
    // never dangles behind a session that can still reference it.
    db.delete(mentorMessages).where(lt(mentorMessages.createdAt, cutoff)).returning({ id: mentorMessages.id }),
    // The funnel of games and modes is kept: whether a game got better shows only over months.
    // Uses of a feature live as long as the AI calls they are compared with.
    db
      .delete(productEvents)
      .where(
        or(
          and(
            lt(productEvents.createdAt, productCutoff),
            notInArray(productEvents.event, [...PRACTICE_EVENTS, "feature.run"]),
          ),
          and(lt(productEvents.createdAt, cutoff), eq(productEvents.event, "feature.run")),
        ),
      )
      .returning({ id: productEvents.id }),
    db
      .delete(notificationDeliveries)
      .where(lt(notificationDeliveries.sentAt, cutoff))
      .returning({ id: notificationDeliveries.id }),
    // A shared cache, not a log: the horizon bounds it and lets a better model answer again.
    db.delete(quickTranslations).where(lt(quickTranslations.createdAt, cutoff)).returning({ id: quickTranslations.id }),
    db.delete(quickDetails).where(lt(quickDetails.createdAt, cutoff)).returning({ id: quickDetails.id }),
  ]);

  return {
    dictionary_lookup_logs: dictionaryLookupLogsDeleted.length,
    translation_requests: translationRequestsDeleted.length,
    translation_request_timings: translationRequestTimingsDeleted.length,
    ai_request_latencies: aiRequestLatenciesDeleted.length,
    language_detection_events: languageDetectionEventsDeleted.length,
    notification_history: notificationHistoryDeleted.length,
    momentum_events: momentumEventsDeleted.length,
    bot_sessions: botSessionsDeleted.length,
    user_daily_request_counts: userDailyRequestCountsDeleted.length,
    mentor_messages: mentorMessagesDeleted.length,
    product_events: productEventsDeleted.length,
    notification_deliveries: notificationDeliveriesDeleted.length,
    quick_translations: quickTranslationsDeleted.length,
    quick_details: quickDetailsDeleted.length,
  };
}
