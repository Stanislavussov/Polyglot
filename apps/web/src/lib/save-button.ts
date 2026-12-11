export type SaveState = "unsaved" | "saved" | "removed";

// Unsaved and saved must read apart at a glance (two teal tints did not): a filled Save, then a red Remove.
// Both keep the card's one icon-button shape, so a card's buttons never differ in size.
export const SAVE_BTN =
  "btn-icon !border-primary-edge !bg-primary !text-primary-fg !shadow-primary hover:!bg-primary-hover";
export const SAVED_BTN = "btn-icon !border-danger !text-danger hover:!bg-danger-soft";
