import type { PlanRowId } from "../lib/plan-rows";
import { createStore, type Store } from "./store";

/** The plans over the page, opened by whatever locked thing was pressed; the app shows one sheet, whatever page it is on. */
export interface Offers extends Store<{ feature: PlanRowId | null }> {
  show: (feature: PlanRowId) => void;
  close: () => void;
}

export function createOffers(): Offers {
  const { get, set, subscribe } = createStore<{ feature: PlanRowId | null }>({ feature: null });
  return {
    get,
    subscribe,
    show: (feature) => set({ feature }),
    close: () => set({ feature: null }),
  };
}
