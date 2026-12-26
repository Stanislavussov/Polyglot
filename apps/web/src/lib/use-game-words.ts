import { ref } from "vue";
import { api } from "./api";
import { learnApi } from "./learn-api";
import { practiceStep } from "./practice-log";
import type { SaveState } from "./save-button";

export interface GameWordRef {
  entryId: number | null;
  starterId?: string;
}

/**
 * Keeping, removing and putting back the words met in a game, the same in every game. `game` is null in onboarding, which
 * saves by a route of its own and is no use of a game.
 */
export function useGameWords(
  game: "snake" | "feed" | "explain" | null,
  onSaved: (starterId: string, lang: string, entryId: number) => void,
  remember: () => void,
  saveStarter: (starterId: string, lang: string) => Promise<{ entryId: number }> = learnApi.snakeSaveStarter,
) {
  /** Entries taken out of the dictionary from the game, so the word still offers to put them back. */
  const removed = ref<number[]>([]);
  const savingWord = ref(false);
  let waiting = 0;
  let last: Promise<unknown> = Promise.resolve();
  /** Asked to be kept and not answered yet: a second press must not save the word twice. */
  const asked = new Set<string>();

  function saveState({ entryId }: GameWordRef): SaveState {
    if (entryId === null) return "unsaved";
    return removed.value.includes(entryId) ? "removed" : "saved";
  }

  /**
   * One change to the dictionary at a time; false when the server did not take it. The rest wait their turn: each row
   * after a game has its own Save, and pressed one after another none of them may be lost.
   */
  function changeWord(change: () => Promise<void>): Promise<boolean> {
    waiting++;
    savingWord.value = true;
    const done = last.then(async () => {
      try {
        await change();
        return true;
      } catch {
        return false;
      } finally {
        remember();
        savingWord.value = --waiting > 0;
      }
    });
    last = done;
    return done;
  }

  /** In turn, so what was saved before a failure stays saved and only the rest is offered again. */
  async function saveWords(words: readonly (GameWordRef & { lang: string })[]): Promise<boolean> {
    const fresh = words.flatMap(({ starterId, entryId, lang }) => {
      const key = `${lang}:${starterId}`;
      if (!starterId || entryId !== null || asked.has(key)) return [];
      asked.add(key);
      return [{ starterId, lang, key }];
    });
    const kept = await changeWord(async () => {
      for (const { starterId, lang } of fresh) {
        onSaved(starterId, lang, (await saveStarter(starterId, lang)).entryId);
        if (game) practiceStep(game, "saved");
      }
    });
    for (const { key } of fresh) asked.delete(key);
    return kept;
  }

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
