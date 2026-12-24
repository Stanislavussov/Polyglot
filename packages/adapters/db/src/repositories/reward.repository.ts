import type { RewardRepository } from "@polyglot/core";
import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb } from "../connection.js";
import { learnerRewards } from "../schema.js";

export const rewardRepository: RewardRepository = {
  async earned(userId) {
    const rows = await getDb()
      .select({ reward: learnerRewards.reward, seenAt: learnerRewards.seenAt })
      .from(learnerRewards)
      .where(eq(learnerRewards.userId, userId))
      .orderBy(asc(learnerRewards.earnedAt), asc(learnerRewards.reward));
    return rows.map(({ reward, seenAt }) => ({ reward, seen: seenAt !== null }));
  },

  async grant(userId, rewards) {
    if (rewards.length === 0) return [];
    const rows = await getDb()
      .insert(learnerRewards)
      .values(rewards.map((reward) => ({ userId, reward })))
      .onConflictDoNothing()
      .returning({ reward: learnerRewards.reward });
    return rows.map(({ reward }) => reward);
  },

  async markSeen(userId) {
    await getDb()
      .update(learnerRewards)
      .set({ seenAt: new Date() })
      .where(and(eq(learnerRewards.userId, userId), isNull(learnerRewards.seenAt)));
  },
};
