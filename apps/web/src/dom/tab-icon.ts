import type { Monster } from "@polyglot/core/learner-profile";
import { monsterIconUrl } from "../lib/monster-icon";

const APP_ICON = "/favicon.svg";

export function showTabIcon(monster: Monster | null): void {
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"][type="image/svg+xml"]');
  if (!link) return;
  const styles = getComputedStyle(document.documentElement);
  link.href = monster ? monsterIconUrl(monster, (name) => styles.getPropertyValue(name).trim()) : APP_ICON;
}
