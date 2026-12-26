/**
 * What a learner does on the Path once the level is known (Task 100): where it leads, what to do today, and the steps to
 * the next level. The learner says when a step is theirs: "I can ..." statements are made to be judged by oneself.
 */

import type { PathLoad } from "../../ports/learning-path.repository.js";
import { CEFR_LEVELS, type CefrLevel } from "../../shared/cefr.js";
import type { PlacementRange } from "../placement/placement.js";

/** Activities of the app a step can be trained with. */
export type PathPractice = "pick" | "expressions" | "videos" | "articles" | "grammar" | "mentor" | "mistakes";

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
  /** `learn`: words saved lately, answered right today. Saving them is not yet knowing them (owner, 2026-12-26). */
  id: "review" | "words" | "learn" | "practice";
  done: boolean;
  count: number;
  target: number;
}

const DAY_PLAN: Readonly<Record<PathMinutes, { cards: number; words: number; practice: boolean }>> = {
  10: { cards: 10, words: 3, practice: false },
  30: { cards: 20, words: 5, practice: true },
  60: { cards: 40, words: 7, practice: true },
};

/** How much of the pace the day asks for. */
const LOAD: Readonly<Record<PathLoad, number>> = { lighter: 0.5, same: 1, more: 1.5 };

export interface PathDay {
  due: number;
  reviewed: number;
  saved: number;
  /** Saved lately and fit to be asked in a game. */
  fresh: number;
  /** Of these, answered right today. */
  learned: number;
  practiced: boolean;
}

/** Cards of more than two days wait: new words would only make the pile higher. */
export function hasBacklog(minutes: PathMinutes, { due, reviewed }: Pick<PathDay, "due" | "reviewed">): boolean {
  return due + reviewed > DAY_PLAN[minutes].cards * 2;
}

/** Up to four things for one day. What there is nothing for is left out, never asked for in vain. */
export function dayTasks(minutes: PathMinutes, today: PathDay, load: PathLoad = "same"): PathTask[] {
  const plan = DAY_PLAN[minutes];
  const backlog = hasBacklog(minutes, today);
  const share = LOAD[backlog && load === "more" ? "same" : load];
  const cards = Math.min(Math.ceil(plan.cards * share), today.reviewed + today.due);
  const words = Math.ceil(plan.words * (backlog ? LOAD.lighter : share));
  const task = (id: PathTask["id"], count: number, target: number): PathTask => ({
    id,
    done: count >= target,
    count: Math.min(count, target),
    target,
  });
  const saved = task("words", today.saved, words);
  // Saved, but none of them a game can ask (long phrases): they come back as cards tomorrow.
  const nothingToLearn = saved.done && today.fresh === 0;
  return [
    ...(cards > 0 ? [task("review", today.reviewed, cards)] : []),
    saved,
    ...(nothingToLearn ? [] : [task("learn", today.learned, Math.min(words, today.fresh) || words)]),
    ...(plan.practice ? [task("practice", today.practiced ? 1 : 0, 1)] : []),
  ];
}

/** So many mistakes to come back to are worth a practice of their own. */
const MISTAKES_WORTH_A_PRACTICE = 5;

/** The ways to practise today, the best first: what the learner has not done for the longest time leads. */
export function practiceToday(
  step: PathStep,
  {
    lastDone,
    dueMistakes,
    focus = null,
    yesterday,
  }: {
    lastDone: ReadonlyMap<string, Date>;
    dueMistakes: number;
    /** What helps this learner most now. It leads every other day at most: one thing only is soon dull. */
    focus?: PathPractice | null;
    /** When yesterday began. */
    yesterday: Date;
  },
): PathPractice[] {
  const ways = new Set<PathPractice>([
    ...step.practice,
    ...(dueMistakes >= MISTAKES_WORTH_A_PRACTICE ? (["mistakes"] as const) : []),
    ...(focus ? [focus] : []),
  ]);
  const when = (way: PathPractice) => lastDone.get(way)?.getTime() ?? 0;
  const first = (way: PathPractice) => way === focus && when(way) < yesterday.getTime();
  return [...ways].sort((a, b) => Number(first(b)) - Number(first(a)) || when(a) - when(b));
}
