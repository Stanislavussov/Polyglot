import { isApiError } from "../lib/api-error";
import type { DeviceStorage, Exclusive, Ids, Requests } from "./ports";
import { createStore, type Store } from "./store";

/** One thing the learner did, on its way to the server. */
interface Parcel {
  id: string;
  path: string;
  body: Record<string, unknown>;
}

export interface OutboxState {
  waiting: readonly Parcel[];
  /** The last try failed. */
  stuck: boolean;
}

export interface Outbox extends Store<OutboxState> {
  /** Kept on the device until the server has it: closing the app or losing the network loses nothing. */
  post: (path: string, body: Record<string, unknown>) => void;
  flush: () => Promise<void>;
}

const KEY = "polyglot.outbox";

/** A played word is waiting after a failed try: the games say so. A step of the funnel is not the learner's concern. */
export function answersStuck({ stuck, waiting }: OutboxState): boolean {
  return stuck && waiting.some(({ path }) => path.startsWith("/games/"));
}

/** The server will never take it: a word deleted elsewhere, or a body it does not know. Kept, it would block all behind it. */
function refused(error: unknown): boolean {
  if (!isApiError(error)) return false;
  return error.status >= 400 && error.status < 500 && ![401, 408, 426, 429].includes(error.status);
}

export function createOutbox(ports: {
  requests: Requests;
  storage: DeviceStorage;
  ids: Ids;
  exclusive: Exclusive;
}): Outbox {
  const { requests, storage, ids, exclusive } = ports;
  const { get, set, subscribe } = createStore<OutboxState>({ waiting: [], stuck: false });
  // Read from the storage each time: another tab may have added to it or sent some.
  let inMemory: Parcel[] | null = null;

  function read(): Parcel[] {
    if (inMemory) return inMemory;
    try {
      const saved: unknown = JSON.parse(storage.get(KEY) ?? "[]");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }

  function write(parcels: Parcel[]): void {
    set({ waiting: parcels });
    // A full or blocked storage: kept while the page is open.
    inMemory = storage.set(KEY, JSON.stringify(parcels)) ? null : parcels;
  }

  async function sendAll(): Promise<void> {
    for (let next = read()[0]; next; next = read()[0]) {
      const { id, path, body } = next;
      try {
        await requests.send(path, body);
      } catch (error) {
        if (!refused(error)) {
          set({ waiting: read(), stuck: true });
          return;
        }
      }
      write(read().filter((parcel) => parcel.id !== id));
    }
    set({ stuck: false });
  }

  let sending: Promise<void> | null = null;

  /** In order and one sender at a time, over all tabs: two would send the same answer twice. */
  function flush(): Promise<void> {
    sending ??= exclusive.run(KEY, sendAll).finally(() => {
      sending = null;
      // Added after the last look into the box, while the sender was still closing.
      if (!get().stuck && read().length > 0) void flush();
    });
    return sending;
  }

  return {
    get,
    subscribe,
    flush,
    post(path, body) {
      write([...read(), { id: ids.next(), path, body }]);
      void flush();
    },
  };
}
