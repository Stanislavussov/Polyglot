import { climbPosition, type Point } from "./climb";
import type { ClimbPlace, Companion } from "./types";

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
