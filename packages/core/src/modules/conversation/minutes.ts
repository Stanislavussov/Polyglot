import type { ConversationConfig } from "../../ports/settings.port.js";
import type { Subscription } from "../../ports/subscription.repository.js";
import type { AudienceGroup } from "../../ports/user.repository.js";
import { isUnlimitedRole } from "../entitlements/entitlements.js";
import { resolveMeteredWindowStart } from "../subscriptions/trial.js";

export interface MinutesSubject {
  audienceGroup: AudienceGroup;
  subscriptionPlan: string;
}

/**
 * Which pool a refusal ran out of, so the copy never promises "back on the 1st" to a
 * learner whose minutes do not come back: `once` is Free's single taste of a call,
 * `trial` the whole trial week's pool.
 */
export type MinutesWindow = "month" | "once" | "trial";

/** `remainingSec: null` = no cap. */
export type MinutesDecision =
  | { ok: true; remainingSec: number | null }
  | { ok: false; limitMin: number; window: MinutesWindow };

/** `limitMin: null` = no cap; speech is counted from `since`. */
export interface MinutesAllowance {
  limitMin: number | null;
  window: MinutesWindow;
  since: Date;
}

/** The tier whose call is a one-off taste rather than a monthly pool (Task 91). */
const TASTE_PLAN = "free";

/** Midnight UTC on the first of the month: the window the monthly pool is counted in. */
export function monthStartUtc(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/**
 * The one rule for how much a learner may talk, shared by every channel (Task 91 §3.2):
 * a live trial gets one small pool for the whole week — the trial runs on the top
 * tier, and its monthly pool handed to a learner who has not paid would cost more
 * than the plan's price; Free gets one short call for good, counted from the end of
 * the trial so a week of talking does not also spend the taste; a paid plan gets its
 * calendar-month pool. A plan missing from the table gets 0: a new plan must be
 * priced in minutes on purpose, never handed the expensive path by omission.
 */
export function resolveMinutesAllowance(
  subject: MinutesSubject,
  config: Pick<ConversationConfig, "minutesPerMonth" | "trialMinutes">,
  trial: Pick<Subscription, "status" | "createdAt" | "currentPeriodEnd"> | null,
  now: Date,
): MinutesAllowance {
  if (isUnlimitedRole(subject.audienceGroup)) return { limitMin: null, window: "month", since: monthStartUtc(now) };
  if (trial && trial.status === "active" && trial.currentPeriodEnd.getTime() > now.getTime()) {
    return { limitMin: config.trialMinutes, window: "trial", since: trial.createdAt };
  }
  const limit = config.minutesPerMonth[subject.subscriptionPlan];
  const limitMin = limit === null ? null : typeof limit === "number" && limit > 0 ? limit : 0;
  if (subject.subscriptionPlan === TASTE_PLAN) {
    return { limitMin, window: "once", since: resolveMeteredWindowStart(new Date(0), trial?.currentPeriodEnd) };
  }
  return { limitMin, window: "month", since: monthStartUtc(now) };
}

export function checkConversationMinutes(allowance: MinutesAllowance, usedSec: number): MinutesDecision {
  if (allowance.limitMin === null) return { ok: true, remainingSec: null };
  const remainingSec = Math.floor(allowance.limitMin * 60 - usedSec);
  return remainingSec > 0
    ? { ok: true, remainingSec }
    : { ok: false, limitMin: allowance.limitMin, window: allowance.window };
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
