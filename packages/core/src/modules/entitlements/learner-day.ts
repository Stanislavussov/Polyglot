import type { UserLanguageSettings } from "../../ports/user.repository.js";
import { localDayBounds } from "../momentum/momentum.math.js";

/**
 * The day every daily limit is counted in: the learner's own calendar day, so all of it comes back at their midnight.
 * A sliding 24 hours has no moment to name: each use returns at its own hour, and "in 24 hours" was wrong for everyone.
 */
export function learnerDay(
  settings: Pick<UserLanguageSettings, "timezone"> | null | undefined,
  at = new Date(),
): { start: Date; end: Date } {
  return localDayBounds(settings?.timezone || "UTC", at);
}
