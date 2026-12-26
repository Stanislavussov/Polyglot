import type { Look, ThemeChoice } from "../client/ports";

// BaseLayout's head script reads the same key before first paint, so a dark choice never flashes light.
const THEME_STORAGE_KEY = "web.theme";

export function parseThemeChoice(raw: string | null): ThemeChoice {
  return raw === "light" || raw === "dark" ? raw : "system";
}

/** tokens.css pins a theme by [data-theme]; without it the device's preference decides. */
export function themeAttribute(choice: ThemeChoice): "light" | "dark" | null {
  return choice === "system" ? null : choice;
}

function readThemeChoice(): ThemeChoice {
  try {
    return parseThemeChoice(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "system";
  }
}

function applyThemeChoice(choice: ThemeChoice): void {
  const root = document.documentElement;
  const attribute = themeAttribute(choice);
  if (attribute) root.dataset.theme = attribute;
  else delete root.dataset.theme;
  // The installed app's title bar was coloured once on load (BaseLayout); it follows the new theme too.
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = getComputedStyle(root).getPropertyValue("--color-canvas").trim();
  try {
    if (choice === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // Private mode may refuse storage: the theme still applies for this visit.
  }
}

export const look: Look = {
  theme: readThemeChoice,
  wear: applyThemeChoice,
  deviceIsDark: () => window.matchMedia("(prefers-color-scheme: dark)").matches,
  deviceIsCalm: () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
};
