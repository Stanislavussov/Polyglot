import { ref } from "vue";
import { api } from "./api";
import { learnApi } from "./learn-api";
import type { SaveState } from "./save-button";

export interface GameWordRef {
  entryId: number | null;
  starterId?: string;
}

/** Keeping, removing and putting back the words met in a game, the same in every game. */
export function useGameWords(
  onSaved: (starterId: string, lang: string, entryId: number) => void,
  remember: () => void,
  /** How this game's ready-made words are saved: "Word customs" has a set of its own. */
  saveReady: (id: string, lang: string) => Promise<{ entryId: number }> = learnApi.snakeSaveStarter,
) {
  /** Entries taken out of the dictionary from the game, so the word still offers to put them back. */
  const removed = ref<number[]>([]);
  const savingWord = ref(false);

  function saveState({ entryId }: GameWordRef): SaveState {
    if (entryId === null) return "unsaved";
    return removed.value.includes(entryId) ? "removed" : "saved";
  }

  /** One change to the dictionary at a time; false when the server did not take it. */
  async function changeWord(change: () => Promise<void>): Promise<boolean> {
    if (savingWord.value) return true;
    savingWord.value = true;
    try {
      await change();
      return true;
    } catch {
      return false;
    } finally {
      remember();
      savingWord.value = false;
    }
  }

  /** In turn, so what was saved before a failure stays saved and only the rest is offered again. */
  const saveWords = (words: readonly (GameWordRef & { lang: string })[]) =>
    changeWord(async () => {
      for (const { starterId, entryId, lang } of words) {
        if (!starterId || entryId !== null) continue;
        onSaved(starterId, lang, (await saveReady(starterId, lang)).entryId);
      }
    });

  const removeWord = ({ entryId }: GameWordRef) =>
    changeWord(async () => {
      if (entryId === null) return;
      await api.removeEntry(entryId);
      removed.value = [...removed.value, entryId];
    });

  const restoreWord = ({ entryId }: GameWordRef) =>
    changeWord(async () => {
      if (entryId === null) return;
      await api.restoreEntry(entryId);
      removed.value = removed.value.filter((id) => id !== entryId);
    });

  return { removed, removeWord, restoreWord, saveState, saveWords, savingWord };
}
