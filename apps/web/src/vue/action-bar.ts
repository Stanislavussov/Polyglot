import type { Component } from "vue";
import type { Hue } from "../lib/hues";

/** One row of an action menu: a button, a link, or a submenu of further actions. */
export interface BarAction {
  key: string;
  label: string;
  icon: Component;
  danger?: boolean;
  /** Tints the icon only: the button stays neutral so a row of actions is not a rainbow. */
  hue?: Hue;
  href?: string;
  onSelect?: () => void;
  children?: BarAction[];
  /** Not in the learner's plan: the row wears the gem, and `onSelect` opens the plans. */
  locked?: boolean;
}

// Never larger than the room Reka measured: a long menu scrolls instead of leaving a low screen.
export const MENU =
  "menu z-50 min-w-52 max-h-[var(--reka-dropdown-menu-content-available-height)] max-w-[var(--reka-dropdown-menu-content-available-width)] overflow-y-auto p-1";
export const MENU_ITEM = "menu-item";

// `.btn-icon` (36px) and the row's `gap-2`.
const ICON_BUTTON = 36;
const GAP = 8;

/** What an icon row shows in `width` pixels; the rest goes under a "⋯" that takes one place itself. */
export function splitByRoom(actions: BarAction[], width: number): { shown: BarAction[]; folded: BarAction[] } {
  const places = Math.floor((width + GAP) / (ICON_BUTTON + GAP));
  if (actions.length <= places) return { shown: actions, folded: [] };
  const count = Math.max(0, places - 1);
  return { shown: actions.slice(0, count), folded: actions.slice(count) };
}
