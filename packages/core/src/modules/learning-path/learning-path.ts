/**
 * What a learner does on the Path once the level is known (Task 100): where it leads, what to do today, and the skills on
 * the way to the next level (`map/`). A skill is ticked when its scene is played, or when the learner says it is theirs.
 */
import type { DayWordCounts } from "../../ports/vocabulary.repository.js";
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

/** With this many days' worth of saved words still to learn, saving more of them would only pile them up. */
const ENOUGH_WAITING_DAYS = 3;

export interface PathDay extends DayWordCounts {
  /** Words that came into the dictionary today. */
  saved: number;
  practiced: boolean;
  /** Whether the learner may play scenes. */
  scenes: boolean;
}

/** Up to four things for one day. What the learner cannot do is left out: nothing to repeat, no scenes in their plan. */
export function dayTasks(minutes: PathMinutes, today: PathDay): PathTask[] {
  const plan = DAY_PLAN[minutes];
  const task = (id: PathTask["id"], count: number, target: number): PathTask => ({
    id,
    done: count >= target,
    count: Math.min(count, target),
    target,
  });
  const cards = Math.min(plan.cards, today.repeated + today.due);
  // As it stood in the morning, so that neither saving nor learning a word changes what the day asks for.
  const waiting = today.unlearnt + today.learnt - today.saved;
  const saves = waiting < plan.words * ENOUGH_WAITING_DAYS;
  // A saved word is not a known one. After the saving no more is asked than there is to learn: some words have no card.
  const toLearn = saves && today.saved < plan.words ? plan.words : Math.min(plan.words, today.learnt + today.unlearnt);
  return [
    ...(cards > 0 ? [task("review", today.repeated, cards)] : []),
    ...(saves ? [task("words", today.saved, plan.words)] : []),
    ...(toLearn > 0 ? [task("learn", today.learnt, toLearn)] : []),
    ...(plan.practice && today.scenes ? [task("practice", today.practiced ? 1 : 0, 1)] : []),
  ];
}
