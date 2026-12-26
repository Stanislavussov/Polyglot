import { computed, onMounted, ref } from "vue";
import { api } from "../platform/api";
import { haptic } from "../platform/haptics";
import { t } from "../vue/i18n";
import { toast, toastFailure } from "../vue/toast";
import { ApiError } from "./api-error";
import type { SaveState } from "./save-button";
import type { Dictionary, TranslateResult } from "./types";

export function wordKey(card: Pick<TranslateResult, "sourceLang" | "original">): string {
  return `${card.sourceLang}:${card.original.toLowerCase()}`;
}

/**
 * Save and Remove of a translate card, shown as done at once and taken back if the server refuses. Kept per word, so
 * an answer for a word that has left the screen never marks the one that took its place.
 */
export function useCardSave(options: {
  current: () => TranslateResult | null;
  /** The word is in the dictionary under this id, or null: out of it. */
  onChanged: (card: TranslateResult, entryId: number | null) => void;
  /** The signed card is too old to save. */
  onExpired: () => void;
}) {
  const states = ref<Record<string, SaveState | undefined>>({});
  const sent = ref<Record<string, boolean | undefined>>({});
  const dictionaries = ref<Dictionary[]>([]);

  const available = computed(() => {
    const card = options.current();
    return card !== null && (card.savedEntryId != null || !!card.saveToken);
  });
  const state = computed<SaveState>(() => {
    const card = options.current();
    if (!card) return "unsaved";
    return states.value[wordKey(card)] ?? (card.savedEntryId != null ? "saved" : "unsaved");
  });
  const pending = computed(() => {
    const card = options.current();
    return card !== null && sent.value[wordKey(card)] === true;
  });

  /** A card just put on screen knows itself whether it is saved. */
  function reset(card: TranslateResult): void {
    states.value[wordKey(card)] = undefined;
  }

  async function change(card: TranslateResult, next: SaveState, send: () => Promise<number>): Promise<void> {
    const key = wordKey(card);
    if (sent.value[key]) return;
    const before = state.value;
    states.value[key] = next;
    sent.value[key] = true;
    toast(t(next === "saved" ? "web.translate.savedToDictionary" : "web.translate.removed"));
    haptic(next === "saved" ? "success" : "tap");
    try {
      const entryId = await send();
      card.savedEntryId = entryId;
      // A row opened meanwhile puts a new copy of the card on screen.
      const shown = options.current();
      if (shown && wordKey(shown) === key) shown.savedEntryId = entryId;
      options.onChanged(card, next === "saved" ? entryId : null);
    } catch (error) {
      states.value[key] = before;
      toastFailure(next === "saved" ? t("web.photo.notSaved", { words: card.original }) : t("web.common.error"));
      if (error instanceof ApiError && error.status === 403) options.onExpired();
      haptic("error");
    } finally {
      sent.value[key] = undefined;
    }
  }

  // Every saved word lives in the default list; a chosen other list is added on top, as the bot's "add to" does.
  async function save(target?: Dictionary): Promise<void> {
    const card = options.current();
    const token = card?.saveToken;
    if (!card || !token) return;
    await change(card, "saved", async () => {
      const { entryId } = await api.saveTranslation(token);
      if (target && !target.isDefault) await api.placeEntry(entryId, target.id);
      return entryId;
    });
  }

  async function setSaved(saved: boolean): Promise<void> {
    const card = options.current();
    const entryId = card?.savedEntryId;
    if (!card || entryId == null) return;
    await change(card, saved ? "saved" : "removed", async () => {
      await (saved ? api.restoreEntry(entryId) : api.removeEntry(entryId));
      return entryId;
    });
  }

  onMounted(async () => {
    try {
      dictionaries.value = (await api.dictionaries()).items;
    } catch {
      dictionaries.value = []; // the plain Save still works without the list
    }
  });

  return { available, state, pending, dictionaries, reset, save, setSaved };
}

export type CardSave = ReturnType<typeof useCardSave>;
