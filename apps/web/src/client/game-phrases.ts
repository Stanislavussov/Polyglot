import type { PhraseGame, PlayedPhrase } from "../lib/learn-types";
import type { LearnApi } from "./learn-api";
import type { Practice } from "./practice";
import { createSaves, type SavesState } from "./saves";
import type { Store } from "./store";

/** Keeping the phrases of a game that brings its own: they are not in the dictionary until the learner saves them. */
export interface GamePhrases extends Store<SavesState> {
  /** Marks what the dictionary already has. */
  lookUp: () => Promise<void>;
  save: (id: string) => Promise<void>;
}

export function createGamePhrases(
  {
    learnApi,
    practice,
  }: { learnApi: Pick<LearnApi, "savedGamePhrases" | "saveGamePhrase">; practice: Pick<Practice, "step"> },
  { game, phrases }: { game: PhraseGame; phrases: readonly PlayedPhrase[] },
): GamePhrases {
  const { get, subscribe, mark, save } = createSaves({}, { atOnce: true });
  return {
    get,
    subscribe,
    async lookUp() {
      if (phrases.length === 0) return;
      try {
        mark(
          (
            await learnApi.savedGamePhrases(
              game,
              phrases.map(({ id }) => id),
            )
          ).ids,
        );
      } catch {
        // Every phrase then offers Save, which finds the old entry: nothing is lost.
      }
    },
    save: (id) =>
      save(id, async () => {
        await learnApi.saveGamePhrase(game, id);
        practice.step(game, "saved");
      }),
  };
}
