export type SaveState = "unsaved" | "saved" | "removed";

// Unsaved and saved must read apart at a glance (two teal tints did not): a filled, named Save (SaveButton), then a red Remove icon.
export const SAVED_BTN = "btn-icon !bg-danger-soft !text-danger";
