import type { NotificationChannel } from "../../ports/push-subscription.repository.js";

/**
 * Reminders are the bot's, so only someone with Telegram is offered them (owner, 2026-12-25). Whoever already gets
 * them in the installed app keeps the settings: without them there is no way to change or stop what arrives.
 */
export function remindersOffered(telegramId: number | null, channel: NotificationChannel): boolean {
  return telegramId !== null || channel === "web";
}
