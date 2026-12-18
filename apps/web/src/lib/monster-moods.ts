/** What the waiting monster does: `think` is the calm default; the translate card picks one of the others per word. */
export type MonsterMood = "think" | "run" | "search" | "bike" | "skate";

export const TRAVEL_MOODS: readonly MonsterMood[] = ["run", "search", "bike", "skate"];

/** A mood for one wait, from a number in [0, 1) — `Math.random()` in the app, fixed in tests. */
export function pickMood(roll: number): MonsterMood {
  return TRAVEL_MOODS[Math.min(TRAVEL_MOODS.length - 1, Math.floor(roll * TRAVEL_MOODS.length))] ?? "think";
}
