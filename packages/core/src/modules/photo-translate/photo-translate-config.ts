import type { PhotoTranslateConfig } from "../../ports/settings.port.js";

/** One copy, read by the db settings adapter when the `photo_translate` row is missing. */
export const DEFAULT_PHOTO_TRANSLATE_CONFIG: PhotoTranslateConfig = {
  modelId: "google/gemini-3.1-flash-lite",
  // $0.0008 a sign, $0.0024 a full page (measured 2026-12-25): every photo of every day all month is
  // at most about $1.8 on Plus and $2.2 on Pro. Free has a number for whoever got the feature by a personal grant.
  // The numbers are not shown to anybody (owner, 2026-12-25).
  dailyByPlan: { free: 25, plus: 25, pro: 30, unlimited: null },
};

/** No plan and no role goes past this many photos a day: it stops a looping client, not a traveller. */
export const PHOTO_TRANSLATE_DAILY_CEILING = 100;
