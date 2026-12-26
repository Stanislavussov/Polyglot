import { DEFAULT_MONSTER, MONSTER_PART_NAMES, type Monster, readMonster } from "@polyglot/core/learner-profile";
import type { DeviceStorage } from "./ports";
import { createStore, type Store } from "./store";

// The inline script in BaseLayout reads this key too: it hides the app's monster on the loading page.
const CACHE_KEY = "web.monster";

export function sameMonster(a: Monster, b: Monster): boolean {
  return MONSTER_PART_NAMES.every((part) => a[part] === b[part]);
}

/** The learner's own monster, drawn wherever the app shows one; null while it is the app's. */
export interface OwnMonster extends Store<{ monster: Monster | null }> {
  /** Before the first render, so a repeat visit never shows the app's monster first. */
  restore: () => void;
  choose: (stored: Monster | null) => void;
}

export function createOwnMonster({ storage }: { storage: DeviceStorage }): OwnMonster {
  const { get, set, subscribe } = createStore<{ monster: Monster | null }>({ monster: null });
  return {
    get,
    subscribe,
    restore() {
      try {
        const cached = storage.get(CACHE_KEY);
        if (cached) set({ monster: readMonster(JSON.parse(cached)) });
      } catch {
        // Unreadable: the server's copy arrives with the account.
      }
    },
    choose(stored) {
      const monster = readMonster(stored);
      const own = sameMonster(monster, DEFAULT_MONSTER) ? null : monster;
      set({ monster: own });
      storage.set(CACHE_KEY, own && JSON.stringify(own));
    },
  };
}
