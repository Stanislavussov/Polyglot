import { PLACEMENT_LEVELS, type PlacementLevel } from "./questions.js";

/** Three of four: a learner who only guesses among three options gets there about one time in nine. */
export const PLACEMENT_PASS = 3;

/** Not the middle level: a beginner must not meet a wall of B1 sentences first. */
const FIRST_LEVEL: PlacementLevel = "A2";

export interface PlacementBlock {
  level: PlacementLevel;
  correct: number;
}

/** The learner stands between two levels. `from` null: still on the way to A1; `to` null: above all that is asked. */
export interface PlacementRange {
  from: PlacementLevel | null;
  to: PlacementLevel | null;
}

/** The next level to ask about, or null once a passed level has a failed one right above it, or the levels ran out. */
export function nextPlacementLevel(blocks: readonly PlacementBlock[]): PlacementLevel | null {
  const last = blocks.at(-1);
  if (!last) return FIRST_LEVEL;
  const step = last.correct >= PLACEMENT_PASS ? 1 : -1;
  const next = PLACEMENT_LEVELS[PLACEMENT_LEVELS.indexOf(last.level) + step];
  return next && !blocks.some((block) => block.level === next) ? next : null;
}

export function placementRange(blocks: readonly PlacementBlock[]): PlacementRange {
  const passed = blocks
    .filter((block) => block.correct >= PLACEMENT_PASS)
    .map((b) => PLACEMENT_LEVELS.indexOf(b.level));
  const top = Math.max(-1, ...passed);
  return { from: PLACEMENT_LEVELS[top] ?? null, to: PLACEMENT_LEVELS[top + 1] ?? null };
}
