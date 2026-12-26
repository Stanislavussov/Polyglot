import type { MemeTalkConfig } from "../../ports/settings.port.js";

/** One copy, read by the db settings adapter when the `meme_talk` row is missing. */
export const DEFAULT_MEME_TALK_CONFIG: MemeTalkConfig = {
  modelId: "google/gemini-3.1-flash-lite",
  // Counted per description: a round is three memes.
  dailyByPlan: { free: 9, plus: 45, pro: 120, unlimited: null },
};

/** No plan and no role goes past this many a day: it stops a looping client, not a learner. */
export const MEME_TALK_DAILY_CEILING = 300;
