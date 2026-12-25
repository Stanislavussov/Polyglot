/** What the learner has when they set no level: mirrors core DEFAULT_GOAL_LEVEL. */
const DEFAULT_LEVEL = "B1";

/** The level a game opens at: the one set for the language, or the game's highest when that is above all it has. */
export function gameLevel<T extends string>(levels: readonly T[], goal: string = DEFAULT_LEVEL): T {
  return levels.find((level) => level === goal) ?? (levels.at(-1) as T);
}
