import type { SaveState } from "../lib/save-button";
import type { WordOfDay } from "../lib/types";
import type { Api } from "./api";
import type { Language } from "./language";
import { createStore, type Store } from "./store";
import type { Toasts } from "./toasts";

export interface WordOfDayState {
  word: WordOfDay | null;
  open: boolean;
  saved: SaveState;
  pending: boolean;
  /** A text key. */
  notice: string | null;
}

export interface WordOfDayScreen extends Store<WordOfDayState> {
  load: () => Promise<void>;
  show: () => void;
  close: () => void;
  showNotice: (key: string) => void;
  change: (action: "save" | "remove" | "restore") => Promise<void>;
}

export function createWordOfDay(ports: {
  api: Pick<Api, "wordOfDay" | "saveWordOfDay" | "removeEntry" | "restoreEntry">;
  language: Pick<Language, "t">;
  toasts: Pick<Toasts, "done">;
}): WordOfDayScreen {
  const { api, language, toasts } = ports;
  const { get, set, subscribe } = createStore<WordOfDayState>({
    word: null,
    open: false,
    saved: "unsaved",
    pending: false,
    notice: null,
  });

  return {
    get,
    subscribe,
    async load() {
      try {
        const { word } = await api.wordOfDay();
        set({ word, saved: word?.entryId != null ? "saved" : "unsaved" });
      } catch {
        // An extra, not the page's job: without it the translator is whole, so nothing is said.
      }
    },
    show: () => set({ open: true, notice: null }),
    close: () => set({ open: false }),
    showNotice: (notice) => set({ notice }),
    async change(action) {
      const { word, pending } = get();
      if (!word || pending) return;
      set({ pending: true, notice: null });
      try {
        if (action === "save") {
          const { entryId } = await api.saveWordOfDay(word.id, word.lang);
          set({ word: { ...word, entryId } });
        } else if (word.entryId !== null) {
          await (action === "remove" ? api.removeEntry(word.entryId) : api.restoreEntry(word.entryId));
        }
        set({ saved: action === "remove" ? "removed" : "saved" });
        toasts.done(language.t(action === "remove" ? "web.translate.removed" : "web.translate.savedToDictionary"));
      } catch {
        set({ notice: "web.common.error" });
      } finally {
        set({ pending: false });
      }
    },
  };
}
