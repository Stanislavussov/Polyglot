import { ref, shallowRef } from "vue";
import { learnApi, type PhraseGame } from "./learn-api";
import { practiceStep } from "./practice-log";

export interface PlayedPhrase {
  id: string;
  text: string;
  meaning?: { lang: string; text: string };
  example?: string;
  /** False without a meaning in the learner's own language: there is nothing to put on the card. */
  savable: boolean;
}

/** Keeping the phrases of a game that brings its own: they are not in the dictionary until the learner saves them. */
export function useGamePhrases(game: PhraseGame) {
  const saved = shallowRef<ReadonlySet<string>>(new Set());
  const failed = ref<string | null>(null);
  const saving = new Set<string>();
  const mark = (ids: readonly string[]) => {
    saved.value = new Set([...saved.value, ...ids]);
  };

  /** Marks what the dictionary already has. Without an answer every phrase offers Save, which finds the old entry. */
  async function lookUp(ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    try {
      mark((await learnApi.savedGamePhrases(game, ids)).ids);
    } catch {
      // See above: nothing is lost.
    }
  }

  async function save(id: string): Promise<void> {
    if (saving.has(id) || saved.value.has(id)) return;
    saving.add(id);
    if (failed.value === id) failed.value = null;
    try {
      await learnApi.saveGamePhrase(game, id);
      mark([id]);
      practiceStep(game, "saved");
    } catch {
      failed.value = id;
    } finally {
      saving.delete(id);
    }
  }

  return { failed, lookUp, save, saved };
}
