/**
 * Words waiting to reach the dictionary. The learner sees "Saved" at once; from then on this
 * queue owes them the word: it outlives the card, the tab, a lost connection and the browser's
 * habit of stopping the background script.
 */
import type { Failure, Result } from "./messages.js";

export interface PendingWord {
  text: string;
  sourceLang: string;
  /** The sentence it was read in, so the saved card is about the same meaning. */
  context?: string;
}
interface QueuedWord extends PendingWord {
  attempts: number;
}
export interface UnsavedWord extends PendingWord {
  error: Failure;
}

export interface QueueStore {
  read(): Promise<{ queue: QueuedWord[]; unsaved: UnsavedWord[] }>;
  write(state: { queue: QueuedWord[]; unsaved: UnsavedWord[] }): Promise<void>;
}

/** With a retry a minute: a server restart or a tunnel passes, a word that never works does not stay for good. */
export const MAX_ATTEMPTS = 60;

const same = (a: PendingWord, b: PendingWord) => a.text === b.text && a.sourceLang === b.sourceLang;

export function createSaveQueue(store: QueueStore, send: (word: PendingWord) => Promise<Result<unknown>>) {
  // Storage has no transactions: every read-change-write goes through here, one at a time.
  let last: Promise<unknown> = Promise.resolve();
  function update(change: (state: Awaited<ReturnType<QueueStore["read"]>>) => void): Promise<void> {
    const next = last.then(async () => {
      const state = await store.read();
      change(state);
      await store.write(state);
    });
    last = next.catch(() => undefined);
    return next;
  }

  let sending: Promise<void> | undefined;

  async function sendAll(): Promise<void> {
    for (;;) {
      const [word] = (await store.read()).queue;
      if (!word) return;
      const result = await send({
        text: word.text,
        sourceLang: word.sourceLang,
        ...(word.context ? { context: word.context } : {}),
      });
      if (!result.ok && result.error === "disconnected") return;
      const tryLater = !result.ok && result.error === "errGeneral" && word.attempts + 1 < MAX_ATTEMPTS;
      await update((state) => {
        const queued = state.queue.find((item) => same(item, word));
        if (!queued) return;
        if (tryLater) {
          queued.attempts++;
          return;
        }
        state.queue = state.queue.filter((item) => item !== queued);
        if (!result.ok) state.unsaved.push({ text: word.text, sourceLang: word.sourceLang, error: result.error });
      });
      if (tryLater) return;
    }
  }

  return {
    async add(word: PendingWord): Promise<void> {
      await update((state) => {
        state.unsaved = state.unsaved.filter((item) => !same(item, word));
        if (!state.queue.some((item) => same(item, word))) state.queue.push({ ...word, attempts: 0 });
      });
    },
    /** Sends what waits, in order; a second call joins the first, so no word goes out twice. */
    async flush(): Promise<void> {
      sending ??= sendAll().finally(() => {
        sending = undefined;
      });
      await sending;
    },
    async holds(word: PendingWord): Promise<boolean> {
      return (await store.read()).queue.some((item) => same(item, word));
    },
    async isEmpty(): Promise<boolean> {
      return (await store.read()).queue.length === 0;
    },
    async unsaved(): Promise<UnsavedWord[]> {
      return (await store.read()).unsaved;
    },
    forgetUnsaved: () =>
      update((state) => {
        state.unsaved = [];
      }),
    clear: () =>
      update((state) => {
        state.queue = [];
        state.unsaved = [];
      }),
  };
}
