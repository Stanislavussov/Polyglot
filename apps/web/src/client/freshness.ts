import type { Presence, ServerWrites } from "./ports";
import { createStore, type Store } from "./store";

const SETTLE_MS = 300;

/** True from a change until it has been read. */
export interface Following extends Store<{ behind: boolean }> {
  stop: () => void;
}

export interface Freshness {
  /**
   * Reads anew what other changes add up to: after a save that lands late, on the way back to a page the browser kept as
   * it was, and when the app is opened again.
   */
  keep: (refresh: () => unknown) => Following;
}

export function createFreshness({
  serverWrites,
  presence,
}: {
  serverWrites: ServerWrites;
  presence: Presence;
}): Freshness {
  /** Goes up each time the server has taken a change made on this page: a word saved, a card graded. */
  const { get, set, subscribe } = createStore({ writes: 0 });
  serverWrites.follow((method, path) => {
    // The Path shows its own changes itself; a word saved from a scene is a word like any other.
    if (method !== "GET" && (path === "/path/words" || !path.startsWith("/path"))) set({ writes: get().writes + 1 });
  });

  return {
    keep(refresh) {
      const following = createStore({ behind: false });
      let timer: ReturnType<typeof setTimeout> | undefined;
      const ends = [
        subscribe(() => {
          const turn = get().writes;
          following.set({ behind: true });
          clearTimeout(timer);
          timer = setTimeout(async () => {
            await refresh();
            if (turn === get().writes) following.set({ behind: false });
          }, SETTLE_MS);
        }),
        presence.onReturn(refresh),
        presence.follow((here) => {
          if (here) refresh();
        }),
      ];
      return {
        get: following.get,
        subscribe: following.subscribe,
        stop() {
          clearTimeout(timer);
          for (const end of ends) end();
        },
      };
    },
  };
}
