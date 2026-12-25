import type { PhotoTranslateConfig } from "../../ports/settings.port.js";

/** One copy, read by the db settings adapter when the `photo_translate` row is missing. */
export const DEFAULT_PHOTO_TRANSLATE_CONFIG: PhotoTranslateConfig = {
  modelId: "google/gemini-3.1-flash-lite",
  // $0.0008 a sign, $0.0024 a full page (measured 2026-12-25): every photo of every day is at most about $3.6 a month.
  dailyLimit: 50,
};
