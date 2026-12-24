/** What one learner earns by adding a word a day, over all dictionaries they keep with friends. Ids are stored: never rename or reuse one. */
export const LEARNER_REWARDS = [
  { id: "bronze_star", days: 5 },
  { id: "silver_star", days: 7 },
  { id: "gold_star", days: 10 },
  { id: "cup", days: 14 },
  { id: "diamond", days: 21 },
  { id: "crown", days: 30 },
] as const;

/** What every member earns when all of them add a word a day to one dictionary. It also gets a cover per step. */
export const TEAM_REWARDS = [
  { id: "team_bronze", days: 5 },
  { id: "team_silver", days: 14 },
  { id: "team_gold", days: 30 },
] as const;

export type RewardId = (typeof LEARNER_REWARDS)[number]["id"] | (typeof TEAM_REWARDS)[number]["id"];

export interface Reward {
  id: RewardId;
  /** Days in a row it takes. */
  days: number;
}
