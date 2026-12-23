export type SaveState = "unsaved" | "saved" | "removed";

// Unsaved and saved must read apart at a glance (two teal tints did not): a filled Save, then a red Remove.
// Both keep the card's one icon-button shape, so a card's buttons never differ in size.
export const SAVE_BTN = "btn-icon !bg-primary !text-primary-fg";
export const SAVED_BTN = "btn-icon !bg-danger-soft !text-danger";
