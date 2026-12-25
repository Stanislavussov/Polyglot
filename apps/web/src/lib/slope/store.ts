import { PAIR_LEVELS, type PairKind, type PairLevel } from "@polyglot/core/slope-pairs";
import type { KidsKnowledge as Knowledge } from "../kids-memory";

/** How this learner rides. Kept on this device only. */
export interface SlopeSettings {
  kind: PairKind;
  /** Null until chosen: then the level the learner set for English decides. */
  level: PairLevel | null;
  /** Null until chosen: then the system's wish for less motion decides. */
  calm: boolean | null;
  sound: boolean;
  /** When each pair comes back, by its id. */
  known: Knowledge;
}

const KEY = "polyglot.slope";
const FIRST: SlopeSettings = { kind: "phrasal", level: null, calm: null, sound: true, known: {} };

export function loadSlope(): SlopeSettings {
  try {
    const saved = { ...FIRST, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<SlopeSettings>) };
    return {
      ...saved,
      kind: saved.kind === "collocation" ? "collocation" : "phrasal",
      level: PAIR_LEVELS.find((level) => level === saved.level) ?? FIRST.level,
    };
  } catch {
    return { ...FIRST };
  }
}

export function saveSlope(settings: SlopeSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // A full or blocked storage only means the next visit starts afresh.
  }
}
