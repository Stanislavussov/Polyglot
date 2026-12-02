import type { PageName } from "./types";

export type NavigationStep = "top" | "open";

// A tap on the page already shown is a shortcut back to its top, as in native tab bars. A page opened with a
// query (a phrase handed over as ?q=) still reopens clean, or the tap would seem to do nothing.
export function navigationStep(target: PageName, current: PageName, search: string): NavigationStep {
  return target === current && search === "" ? "top" : "open";
}
