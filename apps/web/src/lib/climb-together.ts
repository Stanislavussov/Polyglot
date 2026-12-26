import { ref } from "vue";
import { ApiError, api } from "./api";
import { climbPosition, type Point } from "./climb";
import { t } from "./i18n";
import { me } from "./me-store";
import { toast } from "./toast";
import type { ClimbPlace, Companion, LearnerProfile } from "./types";

/** Null until the server has answered; a failure leaves what was there, and the plan does without. */
export const companions = ref<Companion[] | null>(null);

function show(list: Companion[]): void {
  companions.value = list;
  const climbAsks = list.filter(({ state }) => state === "asks").length;
  if (me.value) me.value = { ...me.value, climbAsks };
}

export async function loadCompanions(): Promise<void> {
  const fresh = await api.climbTogether().catch(() => null);
  if (fresh) show(fresh.companions);
}

// Two answers in a row: the first reply does not know of the second change yet, and must not undo it on the screen.
let latest = 0;

/** Shows `guess` at once and takes it back when the server says no; false then, and the reason has been said. */
async function change(guess: Companion[] | null, request: Promise<{ companions: Companion[] }>): Promise<boolean> {
  const turn = ++latest;
  if (guess) show(guess);
  try {
    const answer = await request;
    if (turn === latest) show(answer.companions);
    return true;
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 0;
    toast(t(status === 409 ? "web.climb.full" : status === 404 ? "web.friends.gone" : "web.common.error"));
    await loadCompanions();
    return false;
  }
}

const without = (friendId: number): Companion[] | null => companions.value?.filter(({ id }) => id !== friendId) ?? null;

/** Going together waits for the answer: it brings the friend's place on the climb. */
export const joinClimb = (friendId: number): Promise<boolean> => change(null, api.answerClimb(friendId, true));

export const declineClimb = (friendId: number): Promise<boolean> =>
  change(without(friendId), api.answerClimb(friendId, false));

export const climbAlone = (friendId: number): Promise<boolean> => change(without(friendId), api.climbAlone(friendId));

export function askToClimb({ id, nickname, monster }: LearnerProfile & { id: number }): Promise<boolean> {
  const asked: Companion = { id, nickname, monster, state: "asked", climb: null };
  return change([...(without(id) ?? []), asked], api.answerClimb(id, true));
}

/** In the language on the page when they learn it too; else in the one they have. */
export function placeFor({ climb }: Companion, lang: string): ClimbPlace | null {
  return climb?.places.find((place) => place.lang === lang) ?? climb?.places[0] ?? null;
}

export interface Climber {
  companion: Companion;
  /** The place on the ridge. */
  foot: Point;
  /** Where the face stands above it: beside the others, never over them. */
  face: Point;
}

const FACE_ABOVE = 17;
const FACE_WIDTH = 18;
const RIGHT_EDGE = 308;

export function climbersOn(lang: string, list: readonly Companion[]): Climber[] {
  const climbers = list.flatMap((companion) => {
    const place = placeFor(companion, lang);
    return place ? [{ companion, foot: climbPosition(place.level, place.stepsDone, place.steps).at }] : [];
  });
  climbers.sort((a, b) => a.foot[0] - b.foot[0]);
  const xs = climbers.map(({ foot }) => foot[0]);
  for (let i = 1; i < xs.length; i++) xs[i] = Math.max(xs[i], xs[i - 1] + FACE_WIDTH);
  // Those pushed past the edge of the picture move back, and the ones before them make room.
  for (let i = xs.length - 1, edge = RIGHT_EDGE; i >= 0; i--, edge -= FACE_WIDTH) xs[i] = Math.min(xs[i], edge);
  return climbers.map((climber, i) => ({ ...climber, face: [xs[i], climber.foot[1] - FACE_ABOVE] }));
}
