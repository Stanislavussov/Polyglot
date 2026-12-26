import type { ProgressRepository } from "../../ports/progress.repository.js";
import type { RewardRepository } from "../../ports/reward.repository.js";
import type { StudyDayRepository } from "../../ports/study-day.repository.js";
import { localDayBounds, localDayKey } from "../momentum/momentum.math.js";
import { type RewardId, STUDY_REWARDS } from "./reward-list.js";

/** A day's reward waits for the next morning (owner, 2026-12-25): it greets the learner instead of interrupting. */
const MORNING_HOUR = 8;
const JOURNAL_MS = 90 * 24 * 60 * 60 * 1000;

export interface StudyRewardDeps {
  progressRepository: Pick<ProgressRepository, "listActivityEvents">;
  studyDayRepository: Pick<StudyDayRepository, "summary" | "add">;
  rewardRepository: Pick<RewardRepository, "grant">;
}

/**
 * Hands out what the days up to yesterday have earned. Run when the learner opens the site, not by a job: a timer would
 * keep the database awake for people who are not there.
 */
export async function grantStudyRewards(
  deps: StudyRewardDeps,
  userId: number,
  timezone: string,
  now: Date,
): Promise<RewardId[]> {
  const { start } = localDayBounds(timezone, now);
  if (now.getTime() - start.getTime() < MORNING_HOUR * 60 * 60 * 1000) return [];
  const { last, count } = await deps.studyDayRepository.summary(userId);
  const yesterday = localDayKey(timezone, new Date(start.getTime() - 1));
  if (last !== null && last >= yesterday) return [];
  const events = await deps.progressRepository.listActivityEvents(userId, new Date(now.getTime() - JOURNAL_MS), start);
  const days = [...new Set(events.map(({ occurredAt }) => localDayKey(timezone, occurredAt)))].filter(
    (day) => last === null || day > last,
  );
  if (days.length === 0) return [];
  await deps.studyDayRepository.add(userId, days);
  const total = count + days.length;
  return deps.rewardRepository.grant(
    userId,
    STUDY_REWARDS.filter((reward) => reward.days <= total).map(({ id }) => id),
  );
}
