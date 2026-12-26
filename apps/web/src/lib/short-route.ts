import type { Point } from "./climb";

/** The near hill of a short route: the foot, two folds of the slope, the hut on top. */
const SLOPE: readonly Point[] = [
  [22, 140],
  [96, 116],
  [150, 108],
  [262, 56],
];

const round = (value: number): number => Math.round(value * 10) / 10;

/** Where on the way up this part of it is, from 0 at the foot to 1 at the hut. */
export function routePoint(part: number): Point {
  const back = 1 - part;
  const weights = [back ** 3, 3 * back ** 2 * part, 3 * back * part ** 2, part ** 3];
  const along = (axis: 0 | 1) => round(SLOPE.reduce((sum, point, i) => sum + point[axis] * weights[i], 0));
  return [along(0), along(1)];
}

const STEPS = 24;

/** The way from the foot up to this part of it. */
export function routeTo(part: number): string {
  return `M${Array.from({ length: STEPS + 1 }, (_, i) => routePoint((part * i) / STEPS).join(" ")).join("L")}`;
}

export interface RouteDay {
  at: Point;
  walked: boolean;
}

/** A stone for every day, the last one at the hut; the learner stands at the last one walked, on the first day at the foot. */
export function routeDays({ days, day, over }: { days: number; day: number; over: boolean }): {
  stones: RouteDay[];
  here: Point;
  passed: string;
} {
  const walked = over ? days : day - 1;
  const stones = Array.from({ length: days }, (_, i) => ({ at: routePoint((i + 1) / days), walked: i < walked }));
  return { stones, here: routePoint(walked / days), passed: routeTo(walked / days) };
}
