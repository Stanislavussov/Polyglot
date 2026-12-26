import type { Reward, RewardId } from "@polyglot/core/rewards";

/** The first one still ahead. By what is earned and not by the days: a streak that starts over leads to the next thing, not to one the learner has. */
export function nextReward(rewards: readonly Reward[], earned: readonly RewardId[]): Reward | null {
  return rewards.find(({ id }) => !earned.includes(id)) ?? null;
}
