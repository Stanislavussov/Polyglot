import type { DeviceStorage } from "./ports";
import { createStore, type Store } from "./store";

export interface GameSwitchesState {
  /** A word opened in a game shows its translation at once, not only when asked. */
  translation: boolean;
  /** A word game says each word aloud once it is answered. One choice for all word games. */
  voice: boolean;
}

/** Kept on this device, like the theme; on until the learner turns them off. */
export interface GameSwitches extends Store<GameSwitchesState> {
  turn: (name: keyof GameSwitchesState, on: boolean) => void;
}

const KEYS: Record<keyof GameSwitchesState, string> = { translation: "web.gameTranslation", voice: "web.gameVoice" };

export function createGameSwitches({ storage }: { storage: DeviceStorage }): GameSwitches {
  const isOn = (name: keyof GameSwitchesState) => storage.get(KEYS[name]) !== "off";
  const { get, set, subscribe } = createStore<GameSwitchesState>({
    translation: isOn("translation"),
    voice: isOn("voice"),
  });
  return {
    get,
    subscribe,
    turn(name, on) {
      if (get()[name] === on) return;
      storage.set(KEYS[name], on ? null : "off");
      set({ [name]: on });
    },
  };
}
