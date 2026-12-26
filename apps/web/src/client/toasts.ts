import { createStore, type Store } from "./store";

export interface ToastState {
  message: string | null;
  failed: boolean;
}

export interface Toasts extends Store<ToastState> {
  /** A short confirmation at the top of the screen; a newer one replaces the shown one, but never a failure. */
  done: (message: string) => void;
  /** Something shown as done turned out not to be. */
  failure: (message: string) => void;
}

const DONE_SHOWN_MS = 2000;
/** Long enough to read a list of words nobody was expecting. */
const FAILURE_SHOWN_MS = 6000;

export function createToasts(): Toasts {
  const { get, set, subscribe } = createStore<ToastState>({ message: null, failed: false });
  let timer: ReturnType<typeof setTimeout> | undefined;

  function show(message: string, failed: boolean): void {
    // A failure may be the only trace of what was lost: nothing takes its place before its time is up.
    const unread = get().failed ? get().message : null;
    if (unread && !failed) return;
    set({ message: unread && unread !== message ? `${unread}\n${message}` : message, failed });
    clearTimeout(timer);
    timer = setTimeout(() => set({ message: null }), failed ? FAILURE_SHOWN_MS : DONE_SHOWN_MS);
  }

  return {
    get,
    subscribe,
    done: (message) => show(message, false),
    failure: (message) => show(message, true),
  };
}
