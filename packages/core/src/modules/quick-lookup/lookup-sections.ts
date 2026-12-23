import type { StoredLookupSection } from "../../ports/lookup-sections.repository.js";
import { FEATURE_KEYS, type FeatureKey } from "../entitlements/entitlements.js";

export const LOOKUP_SECTIONS = [
  "translation",
  "meaning",
  "about",
  "etymology",
  "synonyms",
  "examples",
  "usage",
] as const;
export type LookupSectionId = (typeof LOOKUP_SECTIONS)[number];
/** Everything but the translation, which the lookup itself brings. */
export type DetailSectionId = Exclude<LookupSectionId, "translation">;
export const DETAIL_SECTIONS = LOOKUP_SECTIONS.filter((id): id is DetailSectionId => id !== "translation");

/** `auto` opens with the card, `tap` waits behind a button, `off` is not shown. */
export const LOOKUP_SECTION_MODES = ["auto", "tap", "off"] as const;
export type LookupSectionMode = (typeof LOOKUP_SECTION_MODES)[number];

export interface LookupSection {
  id: LookupSectionId;
  mode: LookupSectionMode;
}

// Only the translation opens by itself: every other section that does costs one more AI answer a word.
const DEFAULT_MODES: Record<LookupSectionId, LookupSectionMode> = {
  translation: "auto",
  meaning: "tap",
  about: "tap",
  etymology: "tap",
  synonyms: "off",
  examples: "off",
  usage: "off",
};

/** Sections a plan has to include. Etymology is sold on the full card, so it is not free here. */
export const SECTION_FEATURES: Partial<Record<LookupSectionId, FeatureKey>> = { etymology: FEATURE_KEYS.etymology };

const isSection = (id: string): id is LookupSectionId => (LOOKUP_SECTIONS as readonly string[]).includes(id);
const isMode = (mode: string): mode is LookupSectionMode => (LOOKUP_SECTION_MODES as readonly string[]).includes(mode);

/**
 * The saved layout as every section exactly once. A section added after the learner arranged their
 * card comes last and switched off: their card does not change by itself.
 */
export function arrangeLookupSections(stored: readonly StoredLookupSection[] | null): LookupSection[] {
  if (!stored) return LOOKUP_SECTIONS.map((id) => ({ id, mode: DEFAULT_MODES[id] }));
  const arranged = new Map<LookupSectionId, LookupSectionMode>();
  for (const { id, mode } of stored) {
    if (isSection(id) && isMode(mode) && !arranged.has(id)) arranged.set(id, mode);
  }
  for (const id of LOOKUP_SECTIONS) if (!arranged.has(id)) arranged.set(id, "off");
  return [...arranged].map(([id, mode]) => ({ id, mode }));
}
