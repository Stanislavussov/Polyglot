import { pageAt } from "../lib/pages";

/** The page this one was opened from, and how many steps of the browser's history lead back to it. */
export interface CameFrom {
  href: string;
  steps: number;
}

const REPLACED_KEY = "web.replaced";

/** Null: opened directly, so there is nothing to return to. */
export function cameFrom(): CameFrom | null {
  const state = window.history.state as { from?: CameFrom | null } | null;
  return state?.from ?? null;
}

/** Through the history and not by a link: the page comes back as it was left, and the two never lead to each other in a circle. */
export function goBack(): void {
  const from = cameFrom();
  if (from) window.history.go(-from.steps);
}

function placeOf(url: URL, opened: URL): CameFrom | null {
  const page = url.origin === window.location.origin ? pageAt(url.pathname) : undefined;
  if (!page || page === "welcome" || url.pathname === opened.pathname) return null;
  return { href: url.pathname + url.search, steps: 1 };
}

/** Opens an address without loading a new document. A step inside the same page keeps where that page was opened from. */
export function openAddress(href: string): void {
  const here = new URL(window.location.href);
  const opened = new URL(href, here);
  const before = cameFrom();
  const inside = here.pathname === opened.pathname;
  const from = inside ? before && { ...before, steps: before.steps + 1 } : placeOf(here, opened);
  window.history.pushState({ from }, "", href);
}

function takeReplaced(): boolean {
  try {
    const replaced = sessionStorage.getItem(REPLACED_KEY) !== null;
    sessionStorage.removeItem(REPLACED_KEY);
    return replaced;
  } catch {
    return false;
  }
}

/** A new document learns from the browser what led to it. A reload, or Back to it, finds that written down already. */
export function arrive(): void {
  const state = window.history.state as { from?: CameFrom | null } | null;
  if (state && "from" in state) return;
  // A new tab names the page its link stood on, but has no history to go back through.
  const alone = window.history.length <= 1;
  const unknown = takeReplaced() || alone || !document.referrer;
  const from = unknown ? null : placeOf(new URL(document.referrer), new URL(window.location.href));
  window.history.replaceState({ ...state, from }, "");
}

/** The new page names this one as what led to it, though Back no longer reaches it: a mark tells `arrive` so. */
export function replacePage(href: string): void {
  try {
    sessionStorage.setItem(REPLACED_KEY, "1");
  } catch {
    // Storage off: Back then opens the page before this one.
  }
  window.location.replace(href);
}
