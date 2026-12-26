import { RUN_LEVELS, type RunLevel } from "@polyglot/core/run-phrases";
import type { KidsKnowledge as Knowledge } from "../lib/kids-memory";
import { keep, readKept } from "./kept";
import type { DeviceStorage } from "./ports";

/** How this learner listens. Kept on this device only. */
export interface RadioSettings {
  /** Null until chosen: then the level the learner set for English decides. */
  level: RunLevel | null;
  sound: boolean;
  /** When each phrase comes back, by its id. */
  known: Knowledge;
}

const KEY = "polyglot.radio";
const FIRST: RadioSettings = { level: null, sound: true, known: {} };

export function loadRadio(storage: DeviceStorage): RadioSettings {
  const saved = { ...FIRST, ...readKept<Partial<RadioSettings>>(storage, KEY) };
  return { ...saved, level: RUN_LEVELS.find((level) => level === saved.level) ?? FIRST.level };
}

export const saveRadio = (storage: DeviceStorage, settings: RadioSettings): void => keep(storage, KEY, settings);
