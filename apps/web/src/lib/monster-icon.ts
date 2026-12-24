import type { Monster } from "@polyglot/core/learner-profile";
import { drawMonster, monsterColor } from "./monster-art";

const APP_ICON = "/favicon.svg";

/** The monster on the logo's tile, as SVG in a 64-unit box: public/favicon.svg with the learner's own monster. */
export function drawMonsterIcon(monster: Monster): string {
  const color = monsterColor(monster);
  // The inner box leaves room for hair and ears, which reach above the monster's own 64 units.
  return (
    '<rect width="64" height="64" rx="14" fill="var(--color-monster-tile)"/>' +
    `<svg x="5" y="4" width="54" height="56" viewBox="4 -4 56 60"><g color="${color}" fill="${color}">${drawMonster(monster)}</g></svg>`
  );
}

/** An icon is a document of its own and cannot see the page's tokens, so their values are written into it. */
export function monsterIconUrl(monster: Monster, token: (name: string) => string): string {
  const drawing = drawMonsterIcon(monster).replace(/var\((--[\w-]+)\)/g, (_, name: string) => token(name));
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${drawing}</svg>`)}`;
}

export function showTabIcon(monster: Monster | null): void {
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"][type="image/svg+xml"]');
  if (!link) return;
  const styles = getComputedStyle(document.documentElement);
  link.href = monster ? monsterIconUrl(monster, (name) => styles.getPropertyValue(name).trim()) : APP_ICON;
}
