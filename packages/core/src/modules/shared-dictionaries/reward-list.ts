/** What one learner earns by adding a word a day, over all dictionaries they keep with friends. Ids are stored: never rename or reuse one. */
export const LEARNER_REWARDS = [
  { id: "ninja_cat", days: 5 },
  { id: "boxer_crab", days: 7 },
  { id: "boss_shark", days: 10 },
  { id: "dj_gorilla", days: 14 },
  { id: "gamer_trex", days: 21 },
  { id: "skull_king", days: 30 },
] as const;

/** What every member earns when all of them add a word a day to one dictionary. It also gets a cover per step. */
export const TEAM_REWARDS = [
  { id: "team_raccoons", days: 5 },
  { id: "team_wolves", days: 14 },
  { id: "team_dragon", days: 30 },
] as const;

export type RewardId = (typeof LEARNER_REWARDS)[number]["id"] | (typeof TEAM_REWARDS)[number]["id"];

export interface Reward {
  id: RewardId;
  /** Days in a row it takes. */
  days: number;
}
