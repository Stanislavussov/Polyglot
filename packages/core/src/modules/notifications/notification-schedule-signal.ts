import type { NotificationRepository } from "../../ports/notification.repository.js";
import type { UserRepository } from "../../ports/user.repository.js";

/**
 * Report every write that can move someone's notification time.
 *
 * The bot answers "is anyone due?" from memory, so a write it never hears about is a notification
 * that never arrives. Wrapping the repositories covers each screen that saves settings, in the bot
 * and on the web, including ones not written yet.
 */
export function withScheduleSignal<
  U extends Pick<UserRepository, "updateSettings">,
  N extends Pick<NotificationRepository, "updatePrefs" | "disableNotifications">,
>(
  repositories: { userRepository: U; notificationRepository: N },
  onChange: () => void,
): { userRepository: U; notificationRepository: N } {
  const { userRepository, notificationRepository } = repositories;
  return {
    userRepository: {
      ...userRepository,
      async updateSettings(...args: Parameters<UserRepository["updateSettings"]>) {
        const saved = await userRepository.updateSettings(...args);
        onChange();
        return saved;
      },
    },
    notificationRepository: {
      ...notificationRepository,
      async updatePrefs(...args: Parameters<NotificationRepository["updatePrefs"]>) {
        await notificationRepository.updatePrefs(...args);
        const [, prefs] = args;
        if (prefs.notificationEnabled !== undefined || prefs.notificationTimes !== undefined) onChange();
      },
      async disableNotifications(userId: number) {
        await notificationRepository.disableNotifications(userId);
        onChange();
      },
    },
  };
}
