import { errorFields, logEvent } from "../../observability/events.js";
import type { RewardRepository } from "../../ports/reward.repository.js";
import type { SharedDictionaryRepository, WordAddition } from "../../ports/shared-dictionary.repository.js";
import type { UserRepository } from "../../ports/user.repository.js";
import { localDayKey } from "../momentum/momentum.math.js";
import { LEARNER_REWARDS, type Reward, type RewardId, TEAM_REWARDS } from "./reward-list.js";
import { daysInRow, teamDaysInRow } from "./streak.js";

export interface RewardDeps {
  sharedDictionaryRepository: SharedDictionaryRepository;
  rewardRepository: RewardRepository;
  userRepository: Pick<UserRepository, "getSettings">;
}

/** Today on the learner's own calendar. */
export async function learnerToday(
  deps: Pick<RewardDeps, "userRepository">,
  userId: number,
): Promise<{ timezone: string; day: string }> {
  const timezone = (await deps.userRepository.getSettings(userId))?.timezone ?? "UTC";
  return { timezone, day: localDayKey(timezone, new Date()) };
}

/** A word taken out on the day it came in never made that day. Taken out later, it did. */
function daysWithWords(additions: readonly WordAddition[], timezone: string): string[] {
  return additions
    .filter(({ day, removedAt }) => !removedAt || localDayKey(timezone, removedAt) !== day)
    .map(({ day }) => day);
}

export interface LearnerStreak {
  days: number;
  addedToday: boolean;
}

async function streakOf(
  deps: Pick<RewardDeps, "userRepository">,
  userId: number,
  additions: readonly WordAddition[],
): Promise<LearnerStreak> {
  if (additions.length === 0) return { days: 0, addedToday: false };
  const { timezone, day } = await learnerToday(deps, userId);
  const days = daysWithWords(additions, timezone);
  return { days: daysInRow(days, day), addedToday: days.includes(day) };
}

/** Over all dictionaries the learner keeps with friends, so a word in any of them makes the day. */
export async function learnerStreak(deps: RewardDeps, userId: number): Promise<LearnerStreak> {
  return streakOf(deps, userId, await deps.sharedDictionaryRepository.additions({ userId }));
}

interface Team {
  /** With each one's own days in a row in this dictionary. */
  members: { userId: number; days: number }[];
  days: number;
}

async function teamOf(deps: RewardDeps, sharedId: number): Promise<Team | null> {
  const people = await deps.sharedDictionaryRepository.people(sharedId);
  const members = people.filter(({ dictionaryId }) => dictionaryId !== null).map(({ userId }) => userId);
  if (members.length < 2) return null;
  const additions = await deps.sharedDictionaryRepository.additions({ sharedId });
  const streaks = await Promise.all(
    members.map(async (userId) => {
      const own = additions.filter((addition) => addition.userId === userId);
      return { userId, days: (await streakOf(deps, userId, own)).days };
    }),
  );
  return { members: streaks, days: teamDaysInRow(streaks.map(({ days }) => days)) };
}

/** How the members of a dictionary are doing together; null while the learner has nobody in it. */
export async function dictionaryTeam(deps: RewardDeps, dictionaryId: number): Promise<{ days: number } | null> {
  const sharedId = await deps.sharedDictionaryRepository.findByDictionary(dictionaryId);
  const team = sharedId === null ? null : await teamOf(deps, sharedId);
  return team && { days: team.days };
}

const reached = (rewards: readonly Reward[], days: number): RewardId[] =>
  rewards.filter((reward) => reward.days <= days).map(({ id }) => id);

/**
 * Hands out what the days in a row have earned, to the members whose word has just made their day and to the team.
 * Never throws: the words are saved already, and the next one catches up on what was missed here.
 */
export async function rewardDays(
  deps: RewardDeps,
  sharedId: number,
  userIds: ReadonlySet<number>,
): Promise<Map<number, RewardId[]>> {
  const earned = new Map<number, RewardId[]>();
  if (userIds.size === 0) return earned;
  const grant = async (userId: number, rewards: RewardId[]) => {
    const fresh = await deps.rewardRepository.grant(userId, rewards);
    if (fresh.length === 0) return;
    earned.set(userId, [...(earned.get(userId) ?? []), ...fresh]);
    logEvent("shared_dictionary.reward_earned", { userId, rewards: fresh.join(",") });
  };
  try {
    for (const userId of userIds)
      await grant(userId, reached(LEARNER_REWARDS, (await learnerStreak(deps, userId)).days));
    const team = await teamOf(deps, sharedId);
    if (team) {
      const steps = TEAM_REWARDS.filter(({ days }) => days <= team.days).map(({ days }) => days);
      const open = await deps.sharedDictionaryRepository.reachTeamDays(sharedId, Math.max(0, ...steps));
      // The team opens a step for good; its reward goes to whoever has kept the days too, the others when they catch up.
      for (const { userId, days } of team.members) await grant(userId, reached(TEAM_REWARDS, Math.min(open, days)));
    }
  } catch (error) {
    logEvent("shared_dictionary.reward_failed", { sharedId, ...errorFields(error) }, "error");
  }
  return earned;
}
