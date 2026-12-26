import { PRACTICE_MODES } from "../practice/modes.js";

/**
 * Everything a learner can do, by one name on every channel. AI calls and uses are both counted
 * under these names, which is what lets the admin panel put a price next to a use.
 */
export const PRODUCT_FEATURES = [
  "translation",
  /** "Clarify", "Other meaning" and a repeated translation. */
  "clarification",
  "etymology",
  "pronunciation",
  "voiceInput",
  "dictionary",
  "wordPacks",
  "photo",
  "photoTranslate",
  /** Reading a page with the browser extension. */
  "extension",
  "friends",
  "sharedDictionaries",
  "wordOfDay",
  "notifications",
  "progress",
  "path",
  "shortRoute",
  "cardTemplate",
  ...PRACTICE_MODES,
] as const;
export type ProductFeature = (typeof PRODUCT_FEATURES)[number];

/** `background` is work nobody asked for at that moment: a notification written by the scheduler. */
export const FEATURE_CHANNELS = ["web", "bot", "extension", "background"] as const;
export type FeatureChannel = (typeof FEATURE_CHANNELS)[number];

/** `product_events.context` of a use: the website's has no prefix, as in `practice.*`. */
export function featureContext(channel: FeatureChannel, feature: ProductFeature): string {
  return channel === "web" ? feature : `${channel}.${feature}`;
}
