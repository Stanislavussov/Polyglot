import type { PathHistory, PathHistoryItem } from "../lib/types";
import type { Api } from "./api";
import type { Queue } from "./queue";
import { createStore, type Store } from "./store";

export interface PathHistoryState {
  /** The latest first. */
  months: readonly PathHistory[];
  failed: boolean;
  busy: boolean;
}

/** The whole climb, day by day. */
export interface PathHistoryScreen extends Store<PathHistoryState> {
  /** The latest month, then each time the one before it. False when it did not come. */
  read: () => Promise<boolean>;
  /** There is a month before those read. */
  earlier: () => boolean;
  /** The learner climbs in more than one language. */
  severalLanguages: () => boolean;
}

/** The languages whose words were studied that day. */
export const langsOf = (items: readonly PathHistoryItem[]): string[] => [
  ...new Set(items.flatMap((item) => ("words" in item ? [item.lang] : []))),
];

export function createPathHistory({
  api,
  planQueue,
}: {
  api: Pick<Api, "pathHistory">;
  planQueue: Pick<Queue, "settled">;
}): PathHistoryScreen {
  const { get, set, subscribe } = createStore<PathHistoryState>({ months: [], failed: false, busy: false });
  const before = () => get().months.at(-1)?.earlier ?? null;
  return {
    get,
    subscribe,
    earlier: () => before() !== null,
    severalLanguages() {
      const items = get().months.flatMap(({ days }) => days.flatMap((day) => day.items));
      return new Set(items.flatMap((item) => ("lang" in item ? [item.lang] : []))).size > 1;
    },
    async read() {
      if (get().busy) return false;
      set({ busy: true, failed: false });
      try {
        // A scene ended a moment ago is still on its way there.
        await planQueue.settled();
        set({ months: [...get().months, await api.pathHistory(before() ?? undefined)] });
        return true;
      } catch {
        set({ failed: true });
        return false;
      } finally {
        set({ busy: false });
      }
    },
  };
}
