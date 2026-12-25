/**
 * Goal ladder rules (`/progress`): day task, rhythm week and word milestones. Pure, so the
 * bot and the web judge one day the same way.
 */
import { localDayKey } from "./momentum.math.js";
import { DEFAULT_MOTIVATION_CONFIG, type MotivationConfig } from "./momentum.types.js";

export interface ProgressGoalsConfig {
  enabled: boolean;
  dayTaskReviews: number;
  rhythmDays: number;
}

export function progressGoalsConfig(config: MotivationConfig): ProgressGoalsConfig {
  return {
    enabled: config.progressGoalsEnabled,
    dayTaskReviews: config.progressDayTaskReviews,
    rhythmDays: config.progressRhythmDays,
  };
}

export const DEFAULT_PROGRESS_GOALS: ProgressGoalsConfig = progressGoalsConfig(DEFAULT_MOTIVATION_CONFIG);

/** Word milestones on words in long-term memory. */
export const PROGRESS_MILESTONES = [10, 50, 100, 250, 500] as const;

/**
 * Learning, not presence: `translate` is excluded so lookups cannot farm a day,
 * and `mentor_turn` because the mentor is Plus/Pro-only — a Free learner could
 * never use it to reach the same goal.
 */
const ACTIVE_DAY_KINDS: ReadonlySet<string> = new Set(["review", "save", "mature", "lesson"]);

export function isActiveDayKind(kind: string): boolean {
  return ACTIVE_DAY_KINDS.has(kind);
}

export interface ActivityEvent {
  kind: string;
  occurredAt: Date;
}

/** Distinct local days with a learning event. Weight is ignored on purpose: a capped-out review still means the learner was there. */
export function learningDays(events: ReadonlyArray<ActivityEvent>, timezone: string): number {
  const days = new Set<string>();
  for (const event of events) {
    if (isActiveDayKind(event.kind)) days.add(localDayKey(timezone, event.occurredAt));
  }
  return days.size;
}

/** Garbage or stale timezone strings live on user rows; a day key must not throw. */
export function safeTimezone(timezone: string | null | undefined): string {
  if (!timezone) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return timezone;
  } catch {
    return "UTC";
  }
}

export function milestonesReached(matureCount: number): number[] {
  return PROGRESS_MILESTONES.filter((milestone) => milestone <= matureCount);
}

/** Next target above both the live count and every badge already claimed — a lapsed word never takes a badge back. */
export function nextMilestone(
  matureCount: number,
  claimed: ReadonlyArray<number>,
): { target: number; remaining: number } | null {
  const floor = Math.max(matureCount, ...claimed, 0);
  const target = PROGRESS_MILESTONES.find((milestone) => milestone > floor);
  return target === undefined ? null : { target, remaining: target - matureCount };
}

export function dayTaskState(
  reviewsToday: number,
  config: ProgressGoalsConfig,
): { done: boolean; reviews: number; target: number } {
  return { done: reviewsToday >= config.dayTaskReviews, reviews: reviewsToday, target: config.dayTaskReviews };
}

export function rhythmWeek(
  activeDaysLast7: number,
  config: ProgressGoalsConfig,
): { met: boolean; days: number; target: number } {
  return { met: activeDaysLast7 >= config.rhythmDays, days: activeDaysLast7, target: config.rhythmDays };
}

export type ProgressGoalType = "day" | "week";

/** The one goal the screen offers: the smallest step not yet taken, or none once both are. */
export function nearestGoal(state: { dayDone: boolean; weekMet: boolean }): ProgressGoalType | null {
  if (!state.dayDone) return "day";
  return state.weekMet ? null : "week";
}
