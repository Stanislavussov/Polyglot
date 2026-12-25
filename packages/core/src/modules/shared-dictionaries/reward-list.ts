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

/** For days of study in all, not in a row: a day off takes nothing away (ADR 0002). */
export const STUDY_REWARDS = [
  { id: "study_torch", days: 3 },
  { id: "study_compass", days: 7 },
  { id: "study_summit", days: 14 },
  { id: "study_lighthouse", days: 30 },
  { id: "study_crown", days: 60 },
] as const;

export type RewardId =
  | (typeof LEARNER_REWARDS)[number]["id"]
  | (typeof TEAM_REWARDS)[number]["id"]
  | (typeof STUDY_REWARDS)[number]["id"];

export interface Reward {
  id: RewardId;
  /** Days it takes: in a row, or in all for `STUDY_REWARDS`. */
  days: number;
}
