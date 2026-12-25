import { DEFAULT_MONSTER } from "@polyglot/core/learner-profile";
import { computed, ref } from "vue";
import { type GuideKind, type GuideOffer, isOfferedUnprompted } from "./install-guide";
import { me } from "./me-store";
import { sameMonster } from "./own-monster";
import type { Me } from "./types";

const CACHE_KEY = "web.firstSteps";
const HIDDEN_KEY = "web.firstSteps.hidden";

export type FirstStepId = "setup" | "monster" | "install";
export interface FirstStep {
  id: FirstStepId;
  done: boolean;
}
type AccountSteps = { setup: boolean; monster: boolean };

export function accountSteps({ firstSteps, profile }: Pick<Me, "firstSteps" | "profile">): AccountSteps | null {
  if (!firstSteps) return null;
  return { setup: firstSteps.setupDone, monster: profile !== null && !sameMonster(profile.monster, DEFAULT_MONSTER) };
}

/** Empty when nothing is left to do. Installing is listed only where it can be done, or already is. */
export function firstSteps(account: AccountSteps | null, install: { kind: GuideKind; offer: GuideOffer }): FirstStep[] {
  if (!account) return [];
  const steps: FirstStep[] = [
    { id: "setup", done: account.setup },
    { id: "monster", done: account.monster },
  ];
  if (install.kind === "none") steps.push({ id: "install", done: true });
  else if (isOfferedUnprompted(install.kind) && !install.offer.never) steps.push({ id: "install", done: false });
  return steps.some(({ done }) => !done) ? steps : [];
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage off: the list comes back on the next visit.
  }
}

function restore(): AccountSteps | null {
  try {
    return JSON.parse(read(CACHE_KEY) ?? "null") as AccountSteps | null;
  } catch {
    return null;
  }
}

// A repeat visit draws the page before the account arrives: the last known list keeps the page from moving then.
const cached = restore();
const hidden = ref(read(HIDDEN_KEY) !== null);

export const knownSteps = computed(() => {
  if (hidden.value) return null;
  return me.value ? accountSteps(me.value) : cached;
});

export function rememberSteps(learner: Me): void {
  write(CACHE_KEY, JSON.stringify(accountSteps(learner)));
}

export function hideFirstSteps(): void {
  hidden.value = true;
  write(HIDDEN_KEY, "1");
}
