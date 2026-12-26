import type { DeviceStorage, Look, ThemeChoice } from "./ports";
import { createStore, type Store } from "./store";

export type SceneTime = "light" | "dark";

export interface AppearanceState {
  theme: ThemeChoice;
  /** Day or night in the monster's games, whatever the theme of the app is. */
  scene: SceneTime;
}

/** A device's preference, not an account's: it applies at once and stays on this device. */
export interface Appearance extends Store<AppearanceState> {
  pickTheme: (theme: ThemeChoice) => void;
  pickScene: (scene: SceneTime) => void;
  /** When a game opens, not once: the theme may have changed since. */
  refreshScene: () => void;
}

const KEY = "web.sceneTime";

/** Until a game was given its own day or night, it follows the app. */
export function sceneTimeOf(saved: string | null, theme: ThemeChoice, deviceIsDark: boolean): SceneTime {
  if (saved === "light" || saved === "dark") return saved;
  if (theme !== "system") return theme;
  return deviceIsDark ? "dark" : "light";
}

export function createAppearance({ look, storage }: { look: Look; storage: DeviceStorage }): Appearance {
  const { get, set, subscribe } = createStore<AppearanceState>({ theme: look.theme(), scene: "light" });
  return {
    get,
    subscribe,
    pickTheme(theme) {
      set({ theme });
      look.wear(theme);
    },
    pickScene(scene) {
      set({ scene });
      storage.set(KEY, scene);
    },
    refreshScene: () => set({ scene: sceneTimeOf(storage.get(KEY), look.theme(), look.deviceIsDark()) }),
  };
}
