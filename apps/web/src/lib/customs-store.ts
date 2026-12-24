import type { CustomsLevel } from "@polyglot/core/word-customs";

/** What closing the app must not lose. A game is short and is not resumed. */
export interface SavedCustoms {
  /** The level the learner picked; empty until they do, and the server then takes the language's own. */
  level: CustomsLevel | "";
  /** Words played, oldest first: a word comes back only after all the others of its level. */
  seen: string[];
  /** Missed and not got right since: they open the next game of their level. */
  again: string[];
}

const KEY = "polyglot.customs";
const NOTHING_SAVED: SavedCustoms = { level: "", seen: [], again: [] };

export function loadCustoms(): SavedCustoms {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<SavedCustoms> | null;
    return { ...NOTHING_SAVED, ...saved };
  } catch {
    return NOTHING_SAVED;
  }
}

export function saveCustoms(saved: SavedCustoms): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // A full or blocked storage loses only the order in which words come back.
  }
}
