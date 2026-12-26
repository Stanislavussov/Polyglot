import type { NotificationChannel } from "./push-subscription.repository.js";
export type SubscriptionPlan = string;
export type AudienceGroup = "admin" | "tester" | "product";

/**
 * Port interface for UserRepository.
 */
export interface User {
  id: number;
  username: string | null;
  audienceGroup: AudienceGroup;
  subscriptionPlan: SubscriptionPlan;
  onboardingStep: number;
  onboarded: boolean;
  isActive: boolean;
  createdAt: Date;
  /** When onboarding was finished; null before that, and for accounts older than the column. */
  onboardedAt?: Date | null;
}

/**
 * Channel-adapter creation DTO. `telegramId` remains here (unlike the domain
 * `User` read model, which no longer carries it) because the bot still delivers
 * to the retained `users.telegram_id` column. A user who signed up with another
 * method (Google on the web) has none until they link Telegram.
 */
export interface NewUser {
  telegramId?: number;
  username?: string | null;
  audienceGroup?: AudienceGroup;
}

export interface UserLanguageSettings {
  id: number;
  userId: number;
  interfaceLang: string;
  nativeLang: string;
  learningLangs: string[];
  timezone: string;
  /** The limit day that was running when the timezone last changed (`moveToTimezone`); absent in most rows. */
  limitDayStart?: Date | null;
  limitDayEnd?: Date | null;
  activeMode: string;
  /** Studies by the Path; null until they choose. Absent only in hand-built fixtures. */
  learnsByPath?: boolean | null;
  /** What they want to get better at (`cleanTopics`). Absent only in hand-built fixtures. */
  learningTopics?: string[];
  lastSourceLang: string | null;
  notificationEnabled: boolean;
  notificationTimes: string[];
  notificationType: string;
  notificationContext: string | null;
  notificationBatchSize: number;
  /** Absent only in hand-built fixtures; every stored row has one ('bot' by default). */
  notificationChannel?: NotificationChannel;
  lastInteractionAt: Date | null;
  /** Last re-engagement ping of the current lapse episode; NULL once the user returns. */
  lastReengagementAt: Date | null;
  /** Re-engagement pings spent in the current lapse episode; 0 while the user is active. */
  reengagementCount: number;
  isActive: boolean;
  updatedAt: Date;
}

export interface UserLearningLanguage {
  languageCode: string;
  proficiencyLevel: string;
}

/**
 * `notification_history.source` marking the one-off D+1 activation nudge
 * (Task 72, slice 8).
 *
 * Defined once here because it is load-bearing on BOTH sides of the feature:
 * `findActivationNudgeCandidates` excludes users that already have a row with
 * this source, and the sweep writes exactly that row after a successful send.
 * If the two ever drifted apart the nudge would fire on every sweep forever.
 */
export const ACTIVATION_NUDGE_SOURCE = "onboarding_nudge";

/** One user due the D+1 activation nudge, with everything the send needs. */
export interface ActivationNudgeCandidate {
  userId: number;
  telegramId: number;
  interfaceLang: string;
  nativeLang: string;
  learningLangs: string[];
}

export interface UserRepository {
  findById(userId: number): Promise<User | null>;
  create(data: NewUser): Promise<User>;
  /**
   * Read the retained legacy `users.telegram_id` chat id for a user, or null.
   *
   * The domain `User` read model no longer carries `telegramId` (Fable T24), but
   * the outbound Telegram path needs the raw chat id as a fallback: migration
   * `0044` creates the `identities` table without backfilling it, so existing
   * and dormant users have no identity row until an inbound message self-heals
   * one. This narrowly-scoped read is a Telegram channel-adapter concern (same
   * justification as `NewUser.telegramId` above) and keeps the neutral
   * `IdentityRepository` port free of channel specifics.
   */
  getTelegramIdById(userId: number): Promise<number | null>;
  /** The row holding this legacy `users.telegram_id` — rows older than `identities` have no identity yet. */
  findIdByTelegramId(telegramId: number): Promise<number | null>;
  /** Give a non-Telegram account its Telegram chat id once Telegram is linked. */
  setTelegramId(userId: number, telegramId: number): Promise<void>;
  getSettings(userId: number): Promise<UserLanguageSettings | null>;
  updateSettings(userId: number, settings: Partial<UserLanguageSettings>): Promise<UserLanguageSettings>;
  updateNativeLang(userId: number, lang: string): Promise<UserLanguageSettings | null>;
  updateLearningLangs(userId: number, langs: string[]): Promise<UserLanguageSettings | null>;
  updateInterfaceLang(userId: number, lang: string): Promise<UserLanguageSettings | null>;
  updateActiveMode(userId: number, mode: string): Promise<UserLanguageSettings | null>;
  /** Study by the Path, or without it. */
  setLearnsByPath(userId: number, on: boolean): Promise<void>;
  setLearningTopics(userId: number, topics: string[]): Promise<void>;
  updateLastSourceLang(userId: number, lang: string | null): Promise<void>;
  updateNotificationPrefs(
    userId: number,
    prefs: { notificationEnabled?: boolean; notificationTimes?: string[]; notificationType?: string },
  ): Promise<UserLanguageSettings | null>;
  updateLastInteraction(userId: number): Promise<void>;
  listActiveByAudienceGroups(audienceGroups: AudienceGroup[]): Promise<User[]>;
  updateAudienceGroup(userId: number, audienceGroup: AudienceGroup): Promise<User | null>;
  updateSubscriptionPlan(userId: number, plan: string): Promise<User | null>;
  hasReleaseAnnouncementDelivery(releaseId: string, audienceGroup: AudienceGroup, userId: number): Promise<boolean>;
  recordReleaseAnnouncementDelivery(releaseId: string, audienceGroup: AudienceGroup, userId: number): Promise<void>;
  /** `step`: where onboarding ended; left out, all of it was walked. */
  markOnboarded(userId: number, step?: number): Promise<User>;
  /**
   * Users due the one-off D+1 activation nudge: onboarded at least 24 h before
   * `now`, still active, with no translation since they finished and no nudge
   * already recorded. `limit` caps one sweep's fan-out.
   */
  findActivationNudgeCandidates(now: Date, limit?: number): Promise<ActivationNudgeCandidate[]>;
  updateOnboardingStep(userId: number, step: number): Promise<User>;
  getLanguageLevels(userId: number): Promise<UserLearningLanguage[]>;
  setLanguageLevel(userId: number, languageCode: string, proficiencyLevel: string): Promise<void>;
}
