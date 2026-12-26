import type { DictionaryItem, EntryDetail } from "../lib/types";
import type { Api } from "./api";
import { createStore, type Store } from "./store";

export interface EntryState {
  entry: EntryDetail | null;
  /** What the list already knows of the word: shown until the card has come. */
  known: DictionaryItem | null;
  failed: boolean;
  /** A text key. */
  notice: string | null;
  /** Asked for more often than the schedule would: the same grade the bot's notification feedback sets. */
  important: boolean;
  saving: boolean;
}

export const entrySourceLang = ({ entry, known }: EntryState): string => entry?.sourceLang ?? known?.sourceLang ?? "";
export const entryHeadword = ({ entry, known }: EntryState): string =>
  entry?.sourceUsage?.headword ?? entry?.original ?? known?.original ?? "";

export interface EntryScreen extends Store<EntryState> {
  /** Null: closed. What was shown stays, as the sheet is still on its way out. */
  open: (id: number | null, known?: DictionaryItem | null) => void;
  /** The word an address asks for. */
  openAsked: (id: string | null) => void;
  retry: () => Promise<void>;
  showNotice: (key: string) => void;
  toggleImportant: () => Promise<void>;
}

/** The whole card of a saved word. */
export function createEntry({ api }: { api: Pick<Api, "entry" | "setDifficulty"> }): EntryScreen {
  const { get, set, subscribe } = createStore<EntryState>({
    entry: null,
    known: null,
    failed: false,
    notice: null,
    important: false,
    saving: false,
  });
  let opened: number | null = null;
  // A slow response for a card the learner already closed must not fill the next one.
  let requestId = 0;

  async function load(): Promise<void> {
    if (opened === null) return;
    const current = ++requestId;
    set({ failed: false });
    try {
      const entry = await api.entry(opened);
      if (current === requestId) set({ entry, important: entry.difficulty === "hard" });
    } catch {
      if (current === requestId) set({ failed: true });
    }
  }

  function open(id: number | null, known: DictionaryItem | null = null): void {
    requestId++;
    opened = id;
    if (id === null) return;
    set({ entry: null, known, failed: false, notice: null, important: false });
    void load();
  }

  return {
    get,
    subscribe,
    open,
    openAsked(asked) {
      const id = Number(asked);
      if (Number.isInteger(id) && id > 0) open(id);
      else set({ failed: true });
    },
    retry: load,
    showNotice: (notice) => set({ notice }),
    async toggleImportant() {
      const { entry, saving, important } = get();
      if (!entry || saving) return;
      set({ important: !important, saving: true });
      try {
        await api.setDifficulty(entry.id, important ? "normal" : "hard");
      } catch {
        set({ important });
      } finally {
        set({ saving: false });
      }
    },
  };
}
