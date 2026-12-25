import type { FriendRepository } from "../../ports/friend.repository.js";
import type { LearnerProfileRepository } from "../../ports/learner-profile.repository.js";
import type { EarnedReward, RewardRepository } from "../../ports/reward.repository.js";
import type { CommonDictionary, SharedDictionaryRepository } from "../../ports/shared-dictionary.repository.js";
import type { VocabularyRepository } from "../../ports/vocabulary.repository.js";
import {
  type AchievementPeriod,
  type Achievements,
  type AchievementsDeps,
  countAchievements,
} from "../momentum/achievements.js";
import { MATURE_INTERVAL_DAYS } from "../srs/word-stage.js";
import { type Friend, findFriend } from "./service.js";

const ACTIVE_DAYS_WINDOW = 28;

export interface FriendCardDeps extends AchievementsDeps {
  friendRepository: FriendRepository;
  learnerProfileRepository: Pick<LearnerProfileRepository, "showsProgress">;
  sharedDictionaryRepository: Pick<SharedDictionaryRepository, "inCommon">;
  rewardRepository: Pick<RewardRepository, "earned">;
  vocabularyRepository: Pick<VocabularyRepository, "countByUser" | "countMatureTranslations" | "listAddedAt">;
  momentumService: { countActiveDays(userId: number, days: number, now: Date): Promise<number> };
}

export interface FriendProgress {
  words: number;
  mature: number;
  /** Out of the last four weeks. */
  activeDays: number;
  /** Lately, by the friend's own calendar. */
  achievements: Record<AchievementPeriod, Achievements>;
  /** What they earned with words in shared dictionaries. */
  rewards: EarnedReward["reward"][];
}

export interface FriendCard {
  friend: Friend;
  /** The learner's own dictionaries that this friend keeps too, or is invited to. */
  dictionaries: CommonDictionary[];
  /** Null unless the friend chose to show it. */
  progress: FriendProgress | null;
}

/** Null when the two are not friends (any more). */
export async function openFriendCard(
  deps: FriendCardDeps,
  userId: number,
  friendId: number,
  now: Date,
): Promise<FriendCard | null> {
  const friend = await findFriend(deps, userId, friendId);
  if (!friend) return null;
  const [dictionaries, shown] = await Promise.all([
    deps.sharedDictionaryRepository.inCommon(userId, friendId),
    deps.learnerProfileRepository.showsProgress(friendId),
  ]);
  if (!shown) return { friend, dictionaries, progress: null };
  const [words, mature, activeDays, achievements, earned] = await Promise.all([
    deps.vocabularyRepository.countByUser(friendId),
    deps.vocabularyRepository.countMatureTranslations(friendId, MATURE_INTERVAL_DAYS),
    deps.momentumService.countActiveDays(friendId, ACTIVE_DAYS_WINDOW, now),
    countAchievements(deps, friendId, now),
    deps.rewardRepository.earned(friendId),
  ]);
  const rewards = earned.map(({ reward }) => reward);
  return { friend, dictionaries, progress: { words, mature, activeDays, achievements, rewards } };
}
