import type { Monster } from "../modules/learner-profile/rules.js";

/** How a learner looks to themselves and to people they share words with. */
export interface LearnerProfile {
  nickname: string;
  monster: Monster;
}

export interface LearnerProfileRepository {
  /** Null for a learner who has no nickname yet. */
  get(userId: number): Promise<LearnerProfile | null>;
  /** Does nothing when the learner already has a profile or the name is taken. */
  create(userId: number, profile: LearnerProfile & { nicknameKey: string }): Promise<void>;
  /** Whether friends may see how the learner is doing; false until they choose it. */
  showsProgress(userId: number): Promise<boolean>;
  setShowsProgress(userId: number, shown: boolean): Promise<void>;
  /** `nicknameKey` is unique among learners: "nickname_taken" leaves the learner's stored profile as it was. */
  save(userId: number, profile: LearnerProfile & { nicknameKey: string }): Promise<"saved" | "nickname_taken">;
}
