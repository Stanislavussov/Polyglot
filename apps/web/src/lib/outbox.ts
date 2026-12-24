import { computed, ref } from "vue";
import { ApiError, request } from "./api";

/** One thing the learner did, on its way to the server. */
interface Parcel {
  id: string;
  path: string;
  body: Record<string, unknown>;
}

const KEY = "polyglot.outbox";

// Read from the storage each time: another tab may have added to it or sent some.
let inMemory: Parcel[] | null = null;

function read(): Parcel[] {
  if (inMemory) return inMemory;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function write(parcels: Parcel[]): void {
  waiting.value = parcels;
  try {
    localStorage.setItem(KEY, JSON.stringify(parcels));
    inMemory = null;
  } catch {
    // A full or blocked storage: kept while the page is open.
    inMemory = parcels;
  }
}

const waiting = ref<Parcel[]>([]);
const stuck = ref(false);

/** A played word is waiting after a failed try: the games say so. A step of the funnel is not the learner's concern. */
export const answersStuck = computed(() => stuck.value && waiting.value.some(({ path }) => path.startsWith("/games/")));

/** The server will never take it: a word deleted elsewhere, or a body it does not know. Kept, it would block all behind it. */
function refused(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  return error.status >= 400 && error.status < 500 && ![401, 408, 426, 429].includes(error.status);
}

async function sendAll(): Promise<void> {
  for (let next = read()[0]; next; next = read()[0]) {
    const { id, path, body } = next;
    try {
      await request<void>("POST", path, body);
    } catch (error) {
      if (!refused(error)) {
        waiting.value = read();
        stuck.value = true;
        return;
      }
    }
    write(read().filter((parcel) => parcel.id !== id));
  }
  stuck.value = false;
}

let sending: Promise<void> | null = null;

/** In order and one sender at a time, over all tabs: two would send the same answer twice. */
export function flushOutbox(): Promise<void> {
  const locks = globalThis.navigator?.locks;
  sending ??= (locks ? locks.request(KEY, sendAll) : sendAll()).finally(() => {
    sending = null;
    // Added after the last look into the box, while the sender was still closing.
    if (!stuck.value && read().length > 0) void flushOutbox();
  });
  return sending;
}

/** Kept on the device until the server has it: closing the app or losing the network loses nothing. */
export function post(path: string, body: Record<string, unknown>): void {
  write([...read(), { id: crypto.randomUUID(), path, body }]);
  void flushOutbox();
}
