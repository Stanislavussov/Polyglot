import { isNotificationDue, notificationRepository } from "@polyglot/adapter-db";
import { createNotificationSchedule } from "@polyglot/adapter-notifications";

/** One per process: settings saves, the web's signal and the scheduler must share the same copy. */
export const notificationSchedule = createNotificationSchedule({
  load: () => notificationRepository.getScheduleOwners(),
  isDue: isNotificationDue,
});
