/**
 * What a learner does on the Path once the level is known (Task 100): where it leads, what to do today, and the skills on
 * the way to the next level (`map/`). A skill is ticked when its scene is played, or when the learner says it is theirs.
 */
import { CEFR_LEVELS, type CefrLevel } from "../../shared/cefr.js";
import type { PlacementRange } from "../placement/placement.js";

/** The level the learner works towards now: the one right above theirs. */
export function nextLevel({ to }: PlacementRange): CefrLevel {
  return to ?? "C2";
}

/** The goal from the settings, unless the learner already stands at it: then the level right above. */
export function pathGoal(range: PlacementRange, wanted: CefrLevel): CefrLevel {
  const next = nextLevel(range);
  return CEFR_LEVELS.indexOf(wanted) > CEFR_LEVELS.indexOf(next) ? wanted : next;
}

export const PATH_MINUTES = [10, 30, 60] as const;
export type PathMinutes = (typeof PATH_MINUTES)[number];
export const DEFAULT_PATH_MINUTES: PathMinutes = 30;

/** Hours of study from nothing, as commonly given for English. An estimate, and the page says "about". */
const HOURS: Readonly<Record<CefrLevel, number>> = { A1: 90, A2: 200, B1: 400, B2: 600, C1: 800, C2: 1100 };
const DAY_MS = 24 * 60 * 60 * 1000;

/** When the goal is reached at this pace, counted from the level already passed: rather late than promised too soon. */
export function pathArrival({ from }: PlacementRange, goal: CefrLevel, minutes: PathMinutes, now: Date): Date {
  const hours = HOURS[goal] - (from ? HOURS[from] : 0);
  return new Date(now.getTime() + Math.ceil((hours * 60) / minutes) * DAY_MS);
}

export interface PathTask {
  id: "review" | "words" | "practice";
  done: boolean;
  count: number;
  target: number;
}

const DAY_PLAN: Readonly<Record<PathMinutes, { cards: number; words: number; practice: boolean }>> = {
  10: { cards: 10, words: 3, practice: false },
  30: { cards: 20, words: 5, practice: true },
  60: { cards: 40, words: 7, practice: true },
};

/** Up to three things for one day. What the learner cannot do is left out: nothing to review, no scenes in their plan. */
export function dayTasks(
  minutes: PathMinutes,
  today: { due: number; reviewed: number; saved: number; practiced: boolean; scenes: boolean },
): PathTask[] {
  const plan = DAY_PLAN[minutes];
  const cards = Math.min(plan.cards, today.reviewed + today.due);
  const task = (id: PathTask["id"], count: number, target: number): PathTask => ({
    id,
    done: count >= target,
    count: Math.min(count, target),
    target,
  });
  return [
    ...(cards > 0 ? [task("review", today.reviewed, cards)] : []),
    task("words", today.saved, plan.words),
    ...(plan.practice && today.scenes ? [task("practice", today.practiced ? 1 : 0, 1)] : []),
  ];
}
