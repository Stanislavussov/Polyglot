import { type AccessId, defaultGroup, type FeatureState, GROUPED_FEATURE_IDS } from "@polyglot/core/paid-features";
import type { DeviceStorage } from "./ports";
import { createStore, type Store } from "./store";

const CACHE_KEY = "web.triedOut";
const TRIED_OUT = GROUPED_FEATURE_IDS.filter((id) => defaultGroup(id) !== "free");

export const isTriedOut = (id: AccessId): boolean => TRIED_OUT.some((triedOut) => triedOut === id);

/** What is still being tried out, and was offered to this learner on the last visit. */
export interface TriedOut extends Store<{ offered: ReadonlySet<string> }> {
  /** Before the first render. */
  restore: () => void;
  remember: (access: Partial<Record<AccessId, FeatureState>>) => void;
}

export function createTriedOut({ storage }: { storage: DeviceStorage }): TriedOut {
  const { get, set, subscribe } = createStore<{ offered: ReadonlySet<string> }>({ offered: new Set() });
  return {
    get,
    subscribe,
    restore() {
      try {
        const cached: unknown = JSON.parse(storage.get(CACHE_KEY) ?? "[]");
        if (Array.isArray(cached)) set({ offered: new Set(cached) });
      } catch {
        // Unreadable: the tiles wait for the server.
      }
    },
    remember(access) {
      const offered = TRIED_OUT.filter((id) => (access[id] ?? "off") !== "off");
      set({ offered: new Set(offered) });
      storage.set(CACHE_KEY, JSON.stringify(offered));
    },
  };
}
