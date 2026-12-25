/** What another process can tell the bot, so the bot need not poll the database to find out. */
export const BOT_SIGNALS = ["notification-schedule", "talk-review", "friend-word", "test-account-link"] as const;

export type BotSignal = (typeof BOT_SIGNALS)[number];

export interface BotSignalPort {
  /** Fire-and-forget: a lost signal delays the bot, it never fails the learner's request. */
  send(signal: BotSignal): void;
}

/** Path of a signal on the bot's internal HTTP server; one definition for the sender and the receiver. */
export function botSignalPath(signal: BotSignal): string {
  return `/signal/${signal}`;
}
