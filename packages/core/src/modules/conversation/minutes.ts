import type { ConversationConfig } from "../../ports/settings.port.js";
import type { AudienceGroup } from "../../ports/user.repository.js";
import { isUnlimitedRole } from "../entitlements/entitlements.js";

export interface MinutesSubject {
  audienceGroup: AudienceGroup;
  subscriptionPlan: string;
}

/** `remainingSec: null` = no monthly cap. */
export type MinutesDecision = { ok: true; remainingSec: number | null } | { ok: false; limitMin: number };

/** Midnight UTC on the first of the month: the window the monthly pool is counted in. */
export function monthStartUtc(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/**
 * The one rule for how much a learner may still talk this month, shared by every channel.
 * A plan missing from the table gets 0: a new plan must be priced in minutes on purpose,
 * never handed the expensive path by omission.
 */
export function checkConversationMinutes(
  subject: MinutesSubject,
  config: Pick<ConversationConfig, "minutesPerMonth">,
  usedSec: number,
): MinutesDecision {
  if (isUnlimitedRole(subject.audienceGroup)) return { ok: true, remainingSec: null };
  const limit = config.minutesPerMonth[subject.subscriptionPlan];
  if (limit === null) return { ok: true, remainingSec: null };
  const limitMin = typeof limit === "number" && limit > 0 ? limit : 0;
  const remainingSec = Math.floor(limitMin * 60 - usedSec);
  return remainingSec > 0 ? { ok: true, remainingSec } : { ok: false, limitMin };
}

/** The tutor starts saying goodbye when this little is left, so a talk ends, not cuts. */
export const WRAP_UP_SEC = 45;

/** Whether this turn's reply should wrap the conversation up. */
export function shouldWrapUp(input: {
  remainingSec: number | null;
  sessionSpeechSec: number;
  maxSessionMin: number;
}): boolean {
  if (input.remainingSec !== null && input.remainingSec <= WRAP_UP_SEC) return true;
  return input.sessionSpeechSec >= input.maxSessionMin * 60 - WRAP_UP_SEC;
}
