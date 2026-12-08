export type SaveState = "unsaved" | "saved" | "removed";

// Unsaved and saved must read apart at a glance (two teal tints did not): a filled Save, then a red Remove.
export const SAVE_BTN = "btn-primary !min-h-11 min-w-11 gap-1.5 sm:!min-h-9 sm:min-w-9 !px-2 !text-sm sm:!px-3";
export const SAVED_BTN =
  "btn-secondary !min-h-11 min-w-11 gap-1.5 sm:!min-h-9 sm:min-w-9 !px-2 !text-sm sm:!px-3 !border-danger !text-danger hover:!bg-danger-soft";
