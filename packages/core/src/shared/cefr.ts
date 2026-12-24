export const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

export type CefrLevel = (typeof CEFR_LEVELS)[number];

/** Same as the column default of `user_learning_languages.proficiency_level`: "I don't know" and an explicit B1 are one. */
export const DEFAULT_GOAL_LEVEL: CefrLevel = "B1";

export function isCefrLevel(value: string): value is CefrLevel {
  return (CEFR_LEVELS as readonly string[]).includes(value);
}

/** The level the learner wants to reach in a language: `proficiencyLevel` holds the goal, not where they are now. */
export function goalLevelOf(
  levels: readonly { languageCode: string; proficiencyLevel: string }[],
  lang: string,
): CefrLevel {
  const stated = levels
    .find((level) => level.languageCode === lang)
    ?.proficiencyLevel.trim()
    .toUpperCase();
  return stated && isCefrLevel(stated) ? stated : DEFAULT_GOAL_LEVEL;
}
