/**
 * Notification Repository Port.
 */
import type { NotificationScheduleOwner } from "../modules/notifications/notification-time.js";
import type { NotificationChannel } from "./push-subscription.repository.js";

export type NotificationType = "srs" | "suggested" | "contextual" | "expressions";

export interface NotificationUser {
  userId: number;
  interfaceLang: string;
  nativeLang: string;
  learningLangs: string[];
  timezone: string;
  notificationEnabled: boolean;
  notificationTimes: string[];
  notificationType: NotificationType;
  notificationContext: string | null;
  /** Cards per notification; above 1 the scheduler sends a review deck instead of one word. */
  notificationBatchSize: number;
  /** Re-engagement pings already sent in the current lapse episode (0 while active). */
  reengagementCount: number;
}

export interface NotificationRepository {
  getUsersForWindow(hour: number, minute?: number): Promise<NotificationUser[]>;
  /** Times of everyone subscribed, for the scheduler's in-memory copy. */
  getScheduleOwners(): Promise<NotificationScheduleOwner[]>;
  /**
   * Lapsed subscribers whose next re-engagement ping is due — silent past the
   * inactivity threshold, past the spacing interval, and whose earliest local
   * slot falls in the given UTC window.
   */
  getUsersForReEngagement(utcHour: number, utcMinute?: number): Promise<NotificationUser[]>;
  /** Stamp a re-engagement ping: advances the count and the spacing clock. */
  recordReEngagement(userId: number): Promise<void>;
  disableNotifications(userId: number): Promise<void>;
  recordSentWord(userId: number, original: string, source: string): Promise<void>;
  /**
   * Original words sent to the user since the given instant, **newest first**
   * (rolling de-dup window).
   *
   * The order is part of the contract: the pickers rank a word's staleness by
   * its position, so a reordered result would change which word they pick.
   */
  getSentWordsSince(userId: number, since: Date): Promise<string[]>;
  /**
   * The same, narrowed to one `source`, newest first.
   *
   * The curated-preset pool and the user's own dictionary need opposite de-dup
   * windows — a five-word dictionary has to keep cycling, sixty presets must
   * not — so each is queried over its own horizon and must not shrink the other.
   */
  getSentWordsFromSourceSince(userId: number, source: string, since: Date): Promise<string[]>;
  /**
   * Whether this user has ever been sent a message filed under `source` — the
   * idempotence guard for one-off deliveries (the trial lifecycle messages),
   * which is why it has no time window.
   */
  hasSentFromSource(userId: number, source: string): Promise<boolean>;
  updatePrefs(
    userId: number,
    prefs: {
      notificationEnabled?: boolean;
      notificationTimes?: string[];
      notificationType?: NotificationType;
      notificationContext?: string | null;
      notificationBatchSize?: number;
      notificationChannel?: NotificationChannel;
      newsEnabled?: boolean;
    },
  ): Promise<void>;
}
