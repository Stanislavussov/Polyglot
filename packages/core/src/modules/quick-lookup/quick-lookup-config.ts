import type { QuickLookupConfig } from "../../ports/settings.port.js";

/** One copy, read by the db settings adapter when the `quick_lookup` row is missing. */
export const DEFAULT_QUICK_LOOKUP_CONFIG: QuickLookupConfig = {
  modelId: "google/gemini-3.1-flash-lite",
  // Counted per AI answer: a word from the learner's dictionary or the shared cache is free.
  dailyByPlan: { free: 30, plus: 150, pro: 300, unlimited: null },
};

/** No plan and no role goes past this many AI answers a day: it stops a looping client, not a reader. */
export const QUICK_LOOKUP_DAILY_CEILING = 2000;

/** A day's AI answers for someone the extension was opened for, unless their gift names another number. */
export const EXTENSION_GRANT_DAILY = 150;

/** Longer selections are sentences; the full translation on the website serves those. */
export const MAX_QUICK_LOOKUP_LENGTH = 60;
