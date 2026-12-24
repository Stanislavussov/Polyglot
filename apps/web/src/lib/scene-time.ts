import { ref } from "vue";
import { readThemeChoice, type ThemeChoice } from "./theme";

export type SceneTime = "light" | "dark";

const KEY = "web.sceneTime";

/** Until a game was given its own day or night, it follows the site. */
export function sceneTimeOf(saved: string | null, theme: ThemeChoice, deviceIsDark: boolean): SceneTime {
  if (saved === "light" || saved === "dark") return saved;
  if (theme !== "system") return theme;
  return deviceIsDark ? "dark" : "light";
}

function read(): SceneTime {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    // Private mode may refuse storage: the game then follows the site.
  }
  const deviceIsDark = typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
  return sceneTimeOf(saved, readThemeChoice(), deviceIsDark);
}

/** Day or night in the monster's games, whatever the site's theme is. Kept on this device. */
export const sceneTime = ref<SceneTime>("light");

/** Read when a game opens, not once: the site's theme may have changed since. */
export function refreshSceneTime(): void {
  sceneTime.value = read();
}

export function pickSceneTime(time: SceneTime): void {
  sceneTime.value = time;
  try {
    localStorage.setItem(KEY, time);
  } catch {
    // The choice still holds for this visit.
  }
}
