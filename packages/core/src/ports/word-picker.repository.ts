/**
 * Port interfaces for the word picker — curated angles and the sets they produce.
 */

export interface WordPickerPreset {
  id: number;
  slug: string;
  emoji: string;
  title: string;
  /** Interface-language code → title; partial, missing codes fall back to `title`. */
  titleI18n: Record<string, string>;
  prompt: string;
  /** Learning languages this angle is offered for; empty means every language. */
  learningLangs: string[];
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface WordPickerRun {
  id: number;
  userId: number;
  presetId: number | null;
  presetTitle: string;
  presetEmoji: string;
  langCode: string;
  nativeLang: string;
  createdAt: Date;
}

export interface WordPickerItem {
  id: number;
  runId: number;
  word: string;
  nativeTranslation: string;
  emoji: string | null;
  itemType: string | null;
  level: string | null;
  exampleTarget: string | null;
  exampleNative: string | null;
  note: string | null;
  sortOrder: number;
  savedEntryId: number | null;
  createdAt: Date;
}

export interface CreateWordPickerRunInput {
  userId: number;
  /** Null for a topic of the learner's own. */
  presetId: number | null;
  topic?: string | null;
  presetTitle: string;
  presetEmoji: string;
  langCode: string;
  nativeLang: string;
}

export interface WordPickerItemInput {
  word: string;
  nativeTranslation: string;
  emoji: string | null;
  itemType: string | null;
  level: string | null;
  exampleTarget: string | null;
  exampleNative: string | null;
  note: string | null;
}

export interface WordPickerPresetRepository {
  findById(id: number): Promise<WordPickerPreset | null>;
  /** Active presets offered for any of `langCodes` — those scoped to one plus the unscoped ones. */
  findActiveForLangs(langCodes: string[]): Promise<WordPickerPreset[]>;
}

export interface WordPickerRunRepository {
  createRun(input: CreateWordPickerRunInput): Promise<WordPickerRun>;
  saveItems(runId: number, items: WordPickerItemInput[]): Promise<WordPickerItem[]>;
  findRunById(runId: number): Promise<WordPickerRun | null>;
  findItemsByRun(runId: number): Promise<WordPickerItem[]>;
  findItemById(itemId: number): Promise<WordPickerItem | null>;
  findUnsavedItemsByRun(runId: number): Promise<WordPickerItem[]>;
  markItemSaved(itemId: number, entryId: number): Promise<void>;
  /** Preset id → when this user last got a set for it, in any language. */
  findLastOpened(userId: number): Promise<Map<number, Date>>;
  /** The dictionary entries saved from sets on these topics of the learner's own, the latest first. */
  findTopicEntries(userId: number, topics: readonly string[]): Promise<{ entryId: number; topic: string }[]>;
  /** Every word already shown to this user for this angle and language; `null` for the learner's own topics. */
  findWordsShownTo(userId: number, presetId: number | null, langCode: string, limit?: number): Promise<string[]>;
}
