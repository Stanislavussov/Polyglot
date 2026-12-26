import type { SaveState } from "../lib/save-button";
import type { Api } from "./api";
import type { LearnApi } from "./learn-api";
import type { Practice } from "./practice";
import { createStore, type Store } from "./store";

export interface GameWordRef {
  entryId: number | null;
  starterId?: string;
}
export type GameWordIn = GameWordRef & { lang: string };
export type WordChange = "save" | "remove" | "restore";

export interface GameWordsPorts {
  api: Pick<Api, "removeEntry" | "restoreEntry">;
  learnApi: Pick<LearnApi, "snakeSaveStarter">;
  practice: Pick<Practice, "step">;
}

export interface GameWordsState {
  /** Entries taken out of the dictionary from the game, so the word still offers to put them back. */
  removed: readonly number[];
  saving: boolean;
  /** The word (`gameWordKey`) the last change did not go through for. */
  failed: string | null;
}

/** What a list of words with their buttons needs, whoever keeps the words. */
export interface WordsInList {
  stateOf: (word: GameWordIn) => SaveState;
  hasFailed: (word: GameWordIn) => boolean;
  change: (word: GameWordIn, change: WordChange) => Promise<void>;
  /** The one button beside a word in a list: saves it, or puts back a removed one. */
  keep: (word: GameWordIn) => Promise<void>;
  forgetFailure: () => void;
  busy: () => boolean;
}

/** Keeping, removing and putting back the words met in a game, the same in every game. */
export interface GameWords extends Store<GameWordsState>, WordsInList {
  stateOf: (word: GameWordRef) => SaveState;
  /** In turn, so what was saved before a failure stays saved and only the rest is offered again. */
  save: (words: readonly GameWordIn[]) => Promise<boolean>;
  /** Taken up from an earlier visit. */
  resume: (removed: readonly number[]) => void;
}

/** The same before and after a ready-made word is saved. */
export const gameWordKey = ({ lang, starterId, entryId }: GameWordIn): string => `${lang}-${starterId ?? entryId}`;

export function createGameWords(
  { api, learnApi, practice }: GameWordsPorts,
  options: {
    /** Null in onboarding, which is no use of a game. */
    game: "snake" | "feed" | "explain" | null;
    /** Where it saves by a route of its own. */
    saveStarter?: (starterId: string, lang: string) => Promise<{ entryId: number }>;
    onSaved: (starterId: string, lang: string, entryId: number) => void;
    remember: () => void;
  },
): GameWords {
  const { game, onSaved, remember, saveStarter = learnApi.snakeSaveStarter } = options;
  const { get, set, subscribe } = createStore<GameWordsState>({ removed: [], saving: false, failed: null });
  let waiting = 0;
  let last: Promise<unknown> = Promise.resolve();
  /** Asked to be kept and not answered yet: a second press must not save the word twice. */
  const asked = new Set<string>();

  /**
   * One change to the dictionary at a time; false when the server did not take it. The rest wait their turn: each row
   * after a game has its own Save, and pressed one after another none of them may be lost.
   */
  function inTurn(change: () => Promise<void>): Promise<boolean> {
    waiting++;
    set({ saving: true });
    const done = last.then(async () => {
      try {
        await change();
        return true;
      } catch {
        return false;
      } finally {
        remember();
        set({ saving: --waiting > 0 });
      }
    });
    last = done;
    return done;
  }

  async function save(words: readonly GameWordIn[]): Promise<boolean> {
    const fresh = words.flatMap((word) => {
      const { starterId, entryId, lang } = word;
      const key = gameWordKey(word);
      if (!starterId || entryId !== null || asked.has(key)) return [];
      asked.add(key);
      return [{ starterId, lang, key }];
    });
    const kept = await inTurn(async () => {
      for (const { starterId, lang } of fresh) {
        onSaved(starterId, lang, (await saveStarter(starterId, lang)).entryId);
        if (game) practice.step(game, "saved");
      }
    });
    for (const { key } of fresh) asked.delete(key);
    return kept;
  }

  const remove = ({ entryId }: GameWordRef) =>
    inTurn(async () => {
      if (entryId === null) return;
      await api.removeEntry(entryId);
      set({ removed: [...get().removed, entryId] });
    });

  const restore = ({ entryId }: GameWordRef) =>
    inTurn(async () => {
      if (entryId === null) return;
      await api.restoreEntry(entryId);
      set({ removed: get().removed.filter((id) => id !== entryId) });
    });

  function stateOf({ entryId }: GameWordRef): SaveState {
    if (entryId === null) return "unsaved";
    return get().removed.includes(entryId) ? "removed" : "saved";
  }

  async function change(word: GameWordIn, how: WordChange): Promise<void> {
    const key = gameWordKey(word);
    const isDone = await { save: () => save([word]), remove: () => remove(word), restore: () => restore(word) }[how]();
    if (!isDone) set({ failed: key });
    else if (get().failed === key) set({ failed: null });
  }

  return {
    get,
    busy: () => get().saving,
    subscribe,
    stateOf,
    hasFailed: (word) => get().failed === gameWordKey(word),
    change,
    keep: (word) => change(word, stateOf(word) === "removed" ? "restore" : "save"),
    save,
    forgetFailure: () => set({ failed: null }),
    resume: (removed) => set({ removed }),
  };
}
