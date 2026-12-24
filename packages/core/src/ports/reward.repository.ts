import type { RewardId } from "../modules/shared-dictionaries/reward-list.js";

export interface EarnedReward {
  reward: RewardId;
  /** Whether the learner has been told on the site. */
  seen: boolean;
}

export interface RewardRepository {
  earned(userId: number): Promise<EarnedReward[]>;
  /** Returns those the learner did not have yet. */
  grant(userId: number, rewards: readonly RewardId[]): Promise<RewardId[]>;
  markSeen(userId: number): Promise<void>;
}
