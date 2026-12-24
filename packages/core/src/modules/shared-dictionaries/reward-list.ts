/** What one learner earns by adding a word a day, over all dictionaries they keep with friends. Ids are stored: never rename or reuse one. */
export const LEARNER_REWARDS = [
  { id: "fox", days: 5 },
  { id: "owl", days: 7 },
  { id: "wolf", days: 10 },
  { id: "bear", days: 14 },
  { id: "lion", days: 21 },
  { id: "dragon", days: 30 },
] as const;

/** What members earn when the team adds a word a day to one dictionary (`teamDaysInRow`). It also gets a cover per step. */
export const TEAM_REWARDS = [
  { id: "team_squad", days: 5 },
  { id: "team_crew", days: 14 },
  { id: "team_legion", days: 30 },
] as const;

export type RewardId = (typeof LEARNER_REWARDS)[number]["id"] | (typeof TEAM_REWARDS)[number]["id"];

export interface Reward {
  id: RewardId;
  /** Days in a row it takes. */
  days: number;
}
