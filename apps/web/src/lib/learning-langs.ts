// Mirrors core MAX_LEARNING_LANGS; the server enforces it.
export const MAX_LEARNING_LANGS = 4;

// Mirrors core CEFR_LEVELS; the server refuses any other.
export const GOAL_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
