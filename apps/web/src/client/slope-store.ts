import { PAIR_LEVELS, type PairKind, type PairLevel } from "@polyglot/core/slope-pairs";
import { type KidsKnowledge as Knowledge, remember } from "../lib/kids-memory";
import { keep, readKept } from "./kept";
import type { DeviceStorage } from "./ports";

/** How this learner rides. Kept on this device only. */
export interface SlopeSettings {
  kind: PairKind;
  /** Null until chosen: then the level the learner set for English decides. */
  level: PairLevel | null;
  /** Null until chosen: then the system's wish for less motion decides. */
  calm: boolean | null;
  sound: boolean;
  /** When each pair comes back, by its id. The one met longest ago stands first: see `rememberRide`. */
  known: Knowledge;
}

const KEY = "polyglot.slope";
const FIRST: SlopeSettings = { kind: "phrasal", level: null, calm: null, sound: true, known: {} };

export function loadSlope(storage: DeviceStorage): SlopeSettings {
  const saved = { ...FIRST, ...readKept<Partial<SlopeSettings>>(storage, KEY) };
  return {
    ...saved,
    kind: saved.kind === "collocation" ? "collocation" : "phrasal",
    level: PAIR_LEVELS.find((level) => level === saved.level) ?? FIRST.level,
  };
}

export const saveSlope = (storage: DeviceStorage, settings: SlopeSettings): void => keep(storage, KEY, settings);

/** Moves what was just ridden with to the end: `due` alone counts in days and cannot tell this ride from the one before it. */
export function rememberRide(known: Knowledge, played: ReadonlyMap<string, boolean>, day: number): Knowledge {
  const after = Object.entries(remember(known, played, day));
  return Object.fromEntries([...after.filter(([id]) => !played.has(id)), ...after.filter(([id]) => played.has(id))]);
}
