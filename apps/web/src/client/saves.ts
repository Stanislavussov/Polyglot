import { isApiError } from "../lib/api-error";
import { createStore, type Store } from "./store";

export interface SavesState {
  saved: ReadonlySet<string>;
  saving: ReadonlySet<string>;
  /** The one that was refused last. */
  failed: string | null;
  /** The day's translations are used up: the failed row says so. */
  limit: { resetAt?: string } | null;
}

export interface Saves extends Store<SavesState> {
  /** They are in the dictionary already. */
  mark: (keys: readonly string[]) => void;
  save: (key: string, send: () => Promise<unknown>) => Promise<void>;
}

const without = (keys: ReadonlySet<string>, gone: string) => new Set([...keys].filter((key) => key !== gone));

/**
 * Saving things that are not in the dictionary yet, each once, by a key; a failure is told at its own row.
 * `atOnce`: shown as saved before the server answers and taken back if it refuses, for a save that only has to be stored.
 */
export function createSaves(_ports: object = {}, { atOnce = false }: { atOnce?: boolean } = {}): Saves {
  const { get, set, subscribe } = createStore<SavesState>({
    saved: new Set(),
    saving: new Set(),
    failed: null,
    limit: null,
  });
  const mark = (keys: readonly string[]) => set({ saved: new Set([...get().saved, ...keys]) });

  return {
    get,
    subscribe,
    mark,
    async save(key, send) {
      const { failed, saved, saving } = get();
      if (saving.has(key) || saved.has(key)) return;
      set({ saving: new Set([...saving, key]), failed: failed === key ? null : failed });
      if (atOnce) mark([key]);
      try {
        await send();
        mark([key]);
      } catch (error) {
        set({
          saved: without(get().saved, key),
          failed: key,
          limit: isApiError(error) && error.code === "limit" ? { resetAt: error.body.resetAt } : null,
        });
      } finally {
        set({ saving: without(get().saving, key) });
      }
    },
  };
}
