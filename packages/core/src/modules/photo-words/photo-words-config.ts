import type { PhotoWordsConfig } from "../../ports/settings.port.js";

/** One copy, read by the db settings adapter when the `photo_words` row is missing. */
export const DEFAULT_PHOTO_WORDS_CONFIG: PhotoWordsConfig = {
  modelId: "google/gemini-3.1-flash-lite",
  // About $0.0008 a photo (measured 2026-12-23): a learner who uses every photo all month costs
  // at most about $0.12 / $0.7 / $1.4.
  dailyByPlan: { free: 5, plus: 30, pro: 60, unlimited: null },
};

/** No plan and no role goes past this many photos a day: it stops a looping client, not a learner. */
export const PHOTO_WORDS_DAILY_CEILING = 300;
