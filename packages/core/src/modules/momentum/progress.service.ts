/**
 * The goal ladder behind `/progress`: turns the live journal into the one view the
 * bot and the web render.
 */
import type { ProgressRepository } from "../../ports/progress.repository.js";
import { localDayBounds, localDayKey } from "./momentum.math.js";
import type { MotivationConfig } from "./momentum.types.js";
import {
  dayTaskState,
  learningDays,
  milestonesReached,
  nearestGoal,
  nextMilestone,
  type ProgressGoalType,
  progressGoalsConfig,
  rhythmWeek,
  safeTimezone,
} from "./progress-goals.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ProgressServiceDeps {
  progressRepository: ProgressRepository;
  getMotivationConfig(): Promise<MotivationConfig>;
  getTimezone(userId: number): Promise<string>;
  countMatureWords(userId: number): Promise<number>;
  now?: () => Date;
}

export interface ProgressView {
  milestone: { target: number; remaining: number } | null;
  day: { done: boolean; reviews: number; target: number };
  week: { met: boolean; days: number; target: number };
  /** `null` once today and this week are both done. */
  goal: ProgressGoalType | null;
}

export function createProgressService(deps: ProgressServiceDeps) {
  const clock = deps.now ?? (() => new Date());

  return {
    /** `null` while the ladder is hidden — the screen then renders exactly what it did before. */
    async getProgressView(userId: number, now = clock()): Promise<ProgressView | null> {
      const config = progressGoalsConfig(await deps.getMotivationConfig());
      if (!config.enabled) return null;

      const timezone = safeTimezone(await deps.getTimezone(userId));
      const weekStart = localDayBounds(timezone, new Date(now.getTime() - 6 * DAY_MS)).start;
      const [events, mature] = await Promise.all([
        deps.progressRepository.listActivityEvents(userId, weekStart, localDayBounds(timezone, now).end),
        deps.countMatureWords(userId),
      ]);
      const claimed = await deps.progressRepository.claimMilestones(userId, milestonesReached(mature), now);

      const today = localDayKey(timezone, now);
      const reviewsToday = events.filter(
        (event) => event.kind === "review" && localDayKey(timezone, event.occurredAt) === today,
      ).length;
      const day = dayTaskState(reviewsToday, config);
      const week = rhythmWeek(learningDays(events, timezone), config);

      return {
        milestone: nextMilestone(mature, claimed),
        day,
        week,
        goal: nearestGoal({ dayDone: day.done, weekMet: week.met }),
      };
    },
  };
}

export type ProgressService = ReturnType<typeof createProgressService>;
