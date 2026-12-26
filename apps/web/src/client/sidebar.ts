import { layoutForDrag, parseSidebarLayout, type SidebarLayout } from "../lib/sidebar-width";
import type { DeviceStorage } from "./ports";
import { createStore, type Store } from "./store";

// The inline script in BaseLayout reads the same key before the first paint.
const STORAGE_KEY = "web.sidebar";

/** The menu beside the page, as wide as this device keeps it. */
export interface Sidebar extends Store<SidebarLayout> {
  toggle: () => void;
  /** Its edge is pulled to here. */
  drag: (x: number) => void;
}

export function createSidebar({ storage }: { storage: DeviceStorage }): Sidebar {
  const { get, set, subscribe } = createStore(parseSidebarLayout(storage.get(STORAGE_KEY)));
  function apply(next: SidebarLayout): void {
    set(next);
    storage.set(STORAGE_KEY, JSON.stringify(next));
  }
  return {
    get,
    subscribe,
    toggle: () => apply({ ...get(), collapsed: !get().collapsed }),
    drag: (x) => apply(layoutForDrag(x, get())),
  };
}
