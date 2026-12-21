import { errorFields, logEvent, type NotificationScheduleOwner } from "@polyglot/core";

/**
 * Who gets notifications at what time, kept in the bot's memory.
 *
 * Neon bills while awake and suspends after five idle minutes, so asking "is anyone due?" every
 * half hour cost hours of compute a day to hear "no". The answer changes only when somebody edits
 * their settings; whoever writes them calls `invalidate`.
 */
export interface NotificationSchedule {
  /** Forget the copy; the next question reads the database again. */
  invalidate(): void;
  isAnyoneDue(utcHour: number, utcMinute: number): Promise<boolean>;
}

export interface NotificationScheduleDeps {
  load: () => Promise<NotificationScheduleOwner[]>;
  /** The rule the delivery query itself applies, so the copy and the query cannot disagree. */
  isDue: (owner: NotificationScheduleOwner, utcHour: number, utcMinute: number) => boolean;
}

export function createNotificationSchedule({ load, isDue }: NotificationScheduleDeps): NotificationSchedule {
  let owners: NotificationScheduleOwner[] | null = null;
  let generation = 0;

  return {
    invalidate() {
      owners = null;
      generation++;
    },
    async isAnyoneDue(utcHour, utcMinute) {
      let current = owners;
      if (!current) {
        const startedAt = generation;
        try {
          current = await load();
        } catch (err) {
          // Not knowing must never cost anyone a notification: let the tick ask the database itself.
          logEvent("notification.schedule_load_failed", errorFields(err), "error");
          return true;
        }
        // Settings changed while the read was in flight, so this copy may already be stale.
        if (startedAt === generation) owners = current;
      }
      return current.some((owner) => isDue(owner, utcHour, utcMinute));
    },
  };
}
