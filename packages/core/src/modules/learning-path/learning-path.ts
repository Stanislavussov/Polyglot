/**
 * What a learner does on the Path once the level is known (Task 100): where it leads, what to do today, and the steps to
 * the next level. The learner says when a step is theirs: "I can ..." statements are made to be judged by oneself.
 */
import { CEFR_LEVELS, type CefrLevel } from "../../shared/cefr.js";
import type { PlacementRange } from "../placement/placement.js";

/** Activities of the app a step can be trained with. */
export type PathPractice = "pick" | "expressions" | "videos" | "articles" | "grammar" | "mentor";

export interface PathStep {
  /** `B1-2`: stored with a learner and part of the message key, so never renumbered. */
  id: string;
  practice: readonly [PathPractice, PathPractice];
}

const PRACTICE: Readonly<Record<CefrLevel, readonly PathStep["practice"][]>> = {
  A1: [
    ["expressions", "mentor"],
    ["expressions", "pick"],
    ["pick", "mentor"],
    ["pick", "mentor"],
  ],
  A2: [
    ["mentor", "grammar"],
    ["expressions", "mentor"],
    ["expressions", "pick"],
    ["grammar", "mentor"],
  ],
  B1: [
    ["mentor", "grammar"],
    ["expressions", "mentor"],
    ["grammar", "mentor"],
    ["articles", "videos"],
  ],
  B2: [
    ["mentor", "grammar"],
    ["expressions", "mentor"],
    ["mentor", "grammar"],
    ["videos", "articles"],
  ],
  C1: [
    ["expressions", "mentor"],
    ["grammar", "mentor"],
    ["expressions", "videos"],
    ["articles", "pick"],
  ],
  C2: [
    ["mentor", "expressions"],
    ["articles", "grammar"],
    ["grammar", "mentor"],
    ["videos", "expressions"],
  ],
};

export function pathSteps(level: CefrLevel): PathStep[] {
  return PRACTICE[level].map((practice, index) => ({ id: `${level}-${index + 1}`, practice }));
}

export const PATH_STEP_IDS: readonly string[] = CEFR_LEVELS.flatMap((level) => pathSteps(level).map(({ id }) => id));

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

/** Two or three things for one day. With nothing to review the first is left out, never asked for in vain. */
export function dayTasks(
  minutes: PathMinutes,
  today: { due: number; reviewed: number; saved: number; practiced: boolean },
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
    ...(plan.practice ? [task("practice", today.practiced ? 1 : 0, 1)] : []),
  ];
}
