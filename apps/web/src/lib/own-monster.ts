import { DEFAULT_MONSTER, MONSTER_PART_NAMES, type Monster, readMonster } from "@polyglot/core/learner-profile";
import { shallowRef } from "vue";

// The inline script in BaseLayout reads this key too: it hides the app's monster on the loading page.
const CACHE_KEY = "web.monster";

export function sameMonster(a: Monster, b: Monster): boolean {
  return MONSTER_PART_NAMES.every((part) => a[part] === b[part]);
}

/** The learner's own monster, drawn wherever the app shows one; null while it is the app's. */
export const ownMonster = shallowRef<Monster | null>(null);

/** Before the first render, so a repeat visit never shows the app's monster first. */
export function restoreOwnMonster(): void {
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) ownMonster.value = readMonster(JSON.parse(cached));
  } catch {
    // Storage off or unreadable: the server's copy arrives with the account.
  }
}

export function setOwnMonster(stored: Monster | null): void {
  const monster = readMonster(stored);
  const own = sameMonster(monster, DEFAULT_MONSTER) ? null : monster;
  ownMonster.value = own;
  try {
    if (own) localStorage.setItem(CACHE_KEY, JSON.stringify(own));
    else localStorage.removeItem(CACHE_KEY);
  } catch {
    // Storage off: the next visit waits for the server.
  }
}
