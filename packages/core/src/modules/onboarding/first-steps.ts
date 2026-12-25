import type { User } from "../../ports/user.repository.js";

/**
 * `users.onboarding_step` of an onboarded learner who came by a friend's link and was asked for the least: the
 * languages screen is where they go on. Everyone else is onboarded with 4 (3 before Task 72).
 */
export const SETUP_LEFT_STEP = 2;
export const SETUP_DONE_STEP = 4;

const NEWCOMER_DAYS = 14;
/** The app is offered to someone who already uses the site, not to someone still finding out what it is. */
const INSTALL_AFTER_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The short list on top of the site: for a newcomer, and for anyone whose first steps are not finished. */
export function firstStepsFor(
  user: Pick<User, "onboarded" | "onboardingStep" | "createdAt">,
  now: Date,
): { setupDone: boolean } | null {
  if (!user.onboarded) return null;
  const setupDone = user.onboardingStep !== SETUP_LEFT_STEP;
  return isYounger(user, NEWCOMER_DAYS, now) || !setupDone ? { setupDone } : null;
}

/** Whether it is time to offer installing the app; the page also waits until its first steps are out of the way. */
export function installOfferDue(user: Pick<User, "onboarded" | "createdAt">, now: Date): boolean {
  return user.onboarded && !isYounger(user, INSTALL_AFTER_DAYS, now);
}

function isYounger(user: Pick<User, "createdAt">, days: number, now: Date): boolean {
  return now.getTime() - user.createdAt.getTime() < days * DAY_MS;
}
