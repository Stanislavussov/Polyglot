import type { PageName } from "./types";

/**
 * Everything that may ask for attention above a page, the most pressing first. There is one place for it and one of
 * them stands there; a new one is a line in this list, never a block of its own on a page.
 */
const ORDER = [
  // What the learner needs to know now.
  "offline",
  "update",
  // News, told once.
  "switched",
  "reward",
  "push",
  "second-way",
  // Invitations, for whoever has just arrived.
  "steps",
  "route",
  "install",
  // Nothing to say: the beta line is back.
  "beta",
] as const;

export type BannerId = (typeof ORDER)[number];
export type InvitationId = Extract<BannerId, "steps" | "route" | "install">;

const INVITATIONS: readonly BannerId[] = ["steps", "route", "install"] satisfies InvitationId[];
export const isInvitation = (id: BannerId | null): id is InvitationId => id !== null && INVITATIONS.includes(id);

const ON_START_PAGE: readonly BannerId[] = ["push", "second-way", "route", "install"];

function fits(id: BannerId, page: PageName): boolean {
  if (id === "offline" || id === "update") return true;
  // The onboarding has one thing to finish.
  if (page === "welcome") return false;
  if (ON_START_PAGE.includes(id)) return page === "translate";
  // A friend's link leads to the friends, so the first steps wait there too.
  if (id === "steps") return page === "translate" || page === "friends";
  // These pages show the reward themselves.
  if (id === "reward") return page !== "progress" && page !== "path";
  return true;
}

/** `turn`: the invitation this visit has shown already. Once it is answered, no other one takes its place until the next visit. */
export function bannerFor(state: {
  page: PageName;
  due: Partial<Record<BannerId, boolean>>;
  turn: InvitationId | null;
}): BannerId | null {
  const waits = (id: BannerId) => isInvitation(id) && state.turn !== null && state.turn !== id;
  return ORDER.find((id) => (id === "beta" || state.due[id]) && fits(id, state.page) && !waits(id)) ?? null;
}

/** On how many days an invitation was seen without an answer, and when last. */
export interface Seen {
  days: number;
  at: number;
}

const DAYS_BEFORE_REST = 3;
const REST_MS = 7 * 24 * 60 * 60 * 1000;

const sameDay = (one: number, other: number) => new Date(one).toDateString() === new Date(other).toDateString();

/** Passed by on three days, an invitation is no longer noticed: it rests for a week and the next one gets its turn. */
export function isResting(seen: Seen | undefined, now: number): boolean {
  if (!seen || seen.days < DAYS_BEFORE_REST) return false;
  return !sameDay(seen.at, now) && now - seen.at < REST_MS;
}

export function seenAt(seen: Seen | undefined, now: number): Seen {
  if (!seen || (seen.days >= DAYS_BEFORE_REST && !sameDay(seen.at, now))) return { days: 1, at: now };
  return sameDay(seen.at, now) ? seen : { days: seen.days + 1, at: now };
}
