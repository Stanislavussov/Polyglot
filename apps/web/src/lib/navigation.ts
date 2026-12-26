import type { PageName } from "./types";

export type NavigationStep = "top" | "open";

// A tap on the page already shown is a shortcut back to its top, as in native tab bars. A page opened with a
// query (a phrase handed over as ?q=) still reopens clean, or the tap would seem to do nothing.
export function navigationStep(target: PageName, current: PageName, search: string): NavigationStep {
  return target === current && search === "" ? "top" : "open";
}

// A plain click switches the view in place; modified clicks (new tab, etc.) keep normal link behaviour.
export function isPlainClick(event: {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}
