import { learnApi } from "../platform/learn-api";
import { practiceStep } from "../vue/practice-log";
import { useSaves } from "../vue/use-saves";
import type { PhraseGame } from "./learn-types";

export interface PlayedPhrase {
  id: string;
  /** Absent for English, the one language most games with phrases of their own have. */
  lang?: string;
  text: string;
  meaning?: { lang: string; text: string };
  example?: string;
  /** False without a meaning in the learner's own language: there is nothing to put on the card. */
  savable: boolean;
}

/** Keeping the phrases of a game that brings its own: they are not in the dictionary until the learner saves them. */
export function useGamePhrases(game: PhraseGame) {
  const { failed, limit, mark, save: saveOnce, saved } = useSaves({ atOnce: true });

  /** Marks what the dictionary already has. Without an answer every phrase offers Save, which finds the old entry. */
  async function lookUp(ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    try {
      mark((await learnApi.savedGamePhrases(game, ids)).ids);
    } catch {
      // See above: nothing is lost.
    }
  }

  const save = (id: string) =>
    saveOnce(id, async () => {
      await learnApi.saveGamePhrase(game, id);
      practiceStep(game, "saved");
    });

  return { failed, limit, lookUp, save, saved };
}
