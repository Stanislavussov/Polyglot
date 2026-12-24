import type { WordExplainConfig } from "../../ports/settings.port.js";

/** One copy, read by the db settings adapter when the `word_explain` row is missing. */
export const DEFAULT_WORD_EXPLAIN_CONFIG: WordExplainConfig = {
  modelId: "google/gemini-3.1-flash-lite",
  // Counted per description the monster listened to: a game of five words takes 5 to 15.
  dailyByPlan: { free: 15, plus: 60, pro: 150, unlimited: null },
};

/** No plan and no role goes past this many a day: it stops a looping client, not a learner. */
export const WORD_EXPLAIN_DAILY_CEILING = 500;
