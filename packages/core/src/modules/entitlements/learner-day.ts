import type { UserLanguageSettings } from "../../ports/user.repository.js";
import { localDayBounds } from "../momentum/momentum.math.js";

type DaySettings = Pick<UserLanguageSettings, "timezone" | "limitDayStart" | "limitDayEnd">;

/** The day that was running when the timezone was changed, while it still runs. */
function heldDay(settings: DaySettings | null | undefined, at: Date): { start: Date; end: Date } | null {
  if (!settings?.limitDayStart || !settings.limitDayEnd || at >= settings.limitDayEnd) return null;
  return { start: settings.limitDayStart, end: settings.limitDayEnd };
}

/**
 * The day every daily limit is counted in: the learner's own calendar day, so all of it comes back at their midnight.
 * A sliding 24 hours has no moment to name: each use returns at its own hour, and "in 24 hours" was wrong for everyone.
 */
export function learnerDay(settings: DaySettings | null | undefined, at = new Date()): { start: Date; end: Date } {
  const day = localDayBounds(settings?.timezone || "UTC", at);
  const held = heldDay(settings, at);
  if (!held) return day;
  return {
    start: held.start < day.start ? held.start : day.start,
    end: held.end > day.end ? held.end : day.end,
  };
}

/**
 * What to store when the learner moves to another timezone. It is midnight somewhere every hour: without the old day
 * being counted to its end, each move to such a place would give every daily limit back.
 */
export function moveToTimezone(
  current: DaySettings | null | undefined,
  timezone: string,
  at = new Date(),
): DaySettings {
  if (!current || current.timezone === timezone) return { timezone };
  const { start, end } = heldDay(current, at) ?? localDayBounds(current.timezone || "UTC", at);
  return { timezone, limitDayStart: start, limitDayEnd: end };
}
