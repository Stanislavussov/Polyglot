import { isApiError } from "../lib/api-error";
import type { SaveState } from "../lib/save-button";
import type { Dictionary, TranslateResult } from "../lib/types";
import type { Api } from "./api";
import type { Language } from "./language";
import type { Haptics } from "./ports";
import { createStore, type Store } from "./store";
import type { Toasts } from "./toasts";

export function wordKey(card: Pick<TranslateResult, "sourceLang" | "original">): string {
  return `${card.sourceLang}:${card.original.toLowerCase()}`;
}

export interface CardSaveOptions {
  current: () => TranslateResult | null;
  /** The word has this entry, in the dictionary or taken out of it: every copy of its card has to know. */
  onChanged: (card: TranslateResult, entryId: number, saved: boolean) => void;
  /** The signed card is too old to save. */
  onExpired: () => void;
}

export interface CardSave
  extends Store<{
    states: Record<string, SaveState | undefined>;
    sent: Record<string, boolean>;
    dictionaries: Dictionary[];
  }> {
  available: () => boolean;
  state: () => SaveState;
  pending: () => boolean;
  loadDictionaries: () => Promise<void>;
  /** A card just put on screen knows itself whether it is saved. */
  reset: (card: TranslateResult) => void;
  save: (target?: Dictionary) => Promise<void>;
  setSaved: (saved: boolean) => Promise<void>;
}

/**
 * Save and Remove of a translate card, shown as done at once and taken back if the server refuses. Kept per word, so
 * an answer for a word that has left the screen never marks the one that took its place.
 */
export function createCardSave(
  ports: {
    api: Pick<Api, "dictionaries" | "placeEntry" | "removeEntry" | "restoreEntry" | "saveTranslation">;
    haptics: Haptics;
    language: Pick<Language, "t">;
    toasts: Pick<Toasts, "done" | "failure">;
  },
  { current, onChanged, onExpired }: CardSaveOptions,
): CardSave {
  const { api, haptics, language, toasts } = ports;
  const { t } = language;
  const { get, set, subscribe } = createStore<ReturnType<CardSave["get"]>>({ states: {}, sent: {}, dictionaries: [] });

  const mark = (key: string, state: SaveState | undefined) => set({ states: { ...get().states, [key]: state } });

  function state(): SaveState {
    const card = current();
    if (!card) return "unsaved";
    return get().states[wordKey(card)] ?? (card.savedEntryId != null ? "saved" : "unsaved");
  }

  async function change(card: TranslateResult, next: SaveState, send: () => Promise<number>): Promise<void> {
    const key = wordKey(card);
    if (get().sent[key]) return;
    const before = state();
    mark(key, next);
    set({ sent: { ...get().sent, [key]: true } });
    toasts.done(t(next === "saved" ? "web.translate.savedToDictionary" : "web.translate.removed"));
    haptics.play(next === "saved" ? "success" : "tap");
    try {
      onChanged(card, await send(), next === "saved");
    } catch (error) {
      mark(key, before);
      toasts.failure(next === "saved" ? t("web.photo.notSaved", { words: card.original }) : t("web.common.error"));
      if (isApiError(error) && error.status === 403) onExpired();
      haptics.play("error");
    } finally {
      set({ sent: { ...get().sent, [key]: false } });
    }
  }

  return {
    get,
    subscribe,
    state,
    available() {
      const card = current();
      return card !== null && (card.savedEntryId != null || !!card.saveToken);
    },
    pending() {
      const card = current();
      return card !== null && get().sent[wordKey(card)] === true;
    },
    async loadDictionaries() {
      try {
        set({ dictionaries: (await api.dictionaries()).items });
      } catch {
        // The plain Save still works without the list.
      }
    },
    reset: (card) => mark(wordKey(card), undefined),
    // Every saved word lives in the default list; a chosen other list is added on top, as the bot's "add to" does.
    async save(target) {
      const card = current();
      const token = card?.saveToken;
      if (!card || !token) return;
      await change(card, "saved", async () => {
        const { entryId } = await api.saveTranslation(token);
        if (target && !target.isDefault) await api.placeEntry(entryId, target.id);
        return entryId;
      });
    },
    async setSaved(saved) {
      const card = current();
      const entryId = card?.savedEntryId;
      if (!card || entryId == null) return;
      await change(card, saved ? "saved" : "removed", async () => {
        await (saved ? api.restoreEntry(entryId) : api.removeEntry(entryId));
        return entryId;
      });
    },
  };
}
