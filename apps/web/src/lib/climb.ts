import { GOAL_LEVELS } from "./learning-langs";
import type { GoalLevel } from "./types";

export type Point = readonly [x: number, y: number];

/** The ridge of the climb's picture: its foot, then one mark for each level, with a bend of the rock before each mark. */
const FOOT: Point = [16, 144];
const RIDGE: readonly { bend: Point; mark: Point }[] = [
  { bend: [38, 136], mark: [58, 133] },
  { bend: [82, 119], mark: [100, 117] },
  { bend: [122, 106], mark: [144, 100] },
  { bend: [168, 82], mark: [188, 79] },
  { bend: [208, 60], mark: [230, 55] },
  { bend: [250, 34], mark: [270, 27] },
];

export const CLIMB_MARKS = GOAL_LEVELS.map((level, index) => ({ level, at: RIDGE[index].mark }));

const line = (points: readonly Point[]): string => points.map((point) => point.join(" ")).join("L");

export const CLIMB_ROUTE = `M${line([FOOT, ...RIDGE.flatMap(({ bend, mark }) => [bend, mark])])}`;

export function markOf(level: GoalLevel): Point {
  return RIDGE[GOAL_LEVELS.indexOf(level)].mark;
}

/** On the way to `level`, never on a mark itself: a step ticked moves the learner on, only the test moves them past it. */
export function climbPosition(level: GoalLevel, stepsDone: number, steps: number): { at: Point; passed: string } {
  const index = GOAL_LEVELS.indexOf(level);
  const { bend, mark } = RIDGE[index];
  const start = index === 0 ? FOOT : RIDGE[index - 1].mark;
  const way = 0.15 + 0.7 * (steps > 0 ? stepsDone / steps : 0);
  const at = way < 0.5 ? between(start, bend, way * 2) : between(bend, mark, way * 2 - 1);
  const before = RIDGE.slice(0, index).flatMap((part) => [part.bend, part.mark]);
  return { at, passed: `M${line([FOOT, ...before, ...(way < 0.5 ? [] : [bend]), at])}` };
}

function between([x1, y1]: Point, [x2, y2]: Point, part: number): Point {
  return [round(x1 + (x2 - x1) * part), round(y1 + (y2 - y1) * part)];
}

const round = (value: number): number => Math.round(value * 10) / 10;
