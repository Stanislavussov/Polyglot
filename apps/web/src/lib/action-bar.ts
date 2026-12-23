import type { Component } from "vue";
import type { Hue } from "./hues";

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
}

export const MENU = "menu z-50 min-w-52 p-1";
export const MENU_ITEM = "menu-item";
