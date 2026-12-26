import type { Reward, RewardId } from "@polyglot/core/rewards";
import { api } from "../platform/api";
import { t } from "../vue/i18n";
import { me } from "../vue/me";

export function rewardNames(rewards: readonly RewardId[]): string {
  return rewards.map((reward) => t(`web.rewards.item.${reward}`)).join(", ");
}

/** The first one still ahead. By what is earned and not by the days: a streak that starts over leads to the next thing, not to one the learner has. */
export function nextReward(rewards: readonly Reward[], earned: readonly RewardId[]): Reward | null {
  return rewards.find(({ id }) => !earned.includes(id)) ?? null;
}

/** The strip about new rewards goes away at once; if the server misses this, it shows again on the next visit. */
export function markRewardsSeen(): void {
  if (!me.value?.newRewards?.length) return;
  me.value = { ...me.value, newRewards: [] };
  void api.rewardsSeen().catch(() => undefined);
}
