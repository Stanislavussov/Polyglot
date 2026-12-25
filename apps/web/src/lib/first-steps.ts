import { DEFAULT_MONSTER } from "@polyglot/core/learner-profile";
import { computed, ref, watch } from "vue";
import { hideLevelOffer } from "./level-offer";
import { me } from "./me-store";
import { sameMonster } from "./own-monster";
import type { Me } from "./types";

// Named anew when its shape changes: a list kept by an older page is not read.
const CACHE_KEY = "web.firstSteps.2";
const HIDDEN_KEY = "web.firstSteps.hidden";

export type FirstStepId = "setup" | "translate" | "pick" | "level" | "monster";
export interface FirstStep {
  id: FirstStepId;
  done: boolean;
}
type Account = Pick<Me, "firstSteps" | "profile" | "installOfferDue">;

/**
 * Each step is a thing worth doing, not a tour of buttons; what this learner cannot open is left out. Empty when
 * nothing is left to do. The setup is listed only for whoever skipped it.
 */
export function firstSteps({ firstSteps: account, profile }: Account): FirstStep[] {
  if (!account) return [];
  const steps: FirstStep[] = account.setupDone ? [] : [{ id: "setup", done: false }];
  steps.push({ id: "translate", done: account.translated });
  if (account.picked !== null) steps.push({ id: "pick", done: account.picked });
  if (account.levelTested !== null) steps.push({ id: "level", done: account.levelTested });
  steps.push({ id: "monster", done: profile !== null && !sameMonster(profile.monster, DEFAULT_MONSTER) });
  return steps.some(({ done }) => !done) ? steps : [];
}

interface Known {
  steps: FirstStep[];
  installDue: boolean;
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

function restore(): Known | null {
  try {
    return JSON.parse(read(CACHE_KEY) ?? "null") as Known | null;
  } catch {
    return null;
  }
}

// A repeat visit draws the page before the account arrives: what was last known keeps the page from moving then.
const cached = restore();
const hidden = ref(read(HIDDEN_KEY) !== null);

const known = computed<Known | null>(() =>
  me.value ? { steps: firstSteps(me.value), installDue: me.value.installOfferDue === true } : cached,
);

watch(known, (now) => {
  if (now && me.value) write(CACHE_KEY, JSON.stringify(now));
});

export const openSteps = computed(() => (hidden.value ? [] : (known.value?.steps ?? [])));

// The visit that ends the list, done or put away, does not put another request in its place.
const listSeen = ref(false);
watch(
  openSteps,
  (steps) => {
    if (steps.length > 0) listSeen.value = true;
  },
  { immediate: true, flush: "sync" },
);

/** The app is offered to someone who already uses the site: some days in, and with the first steps behind them. */
export const installOfferDue = computed(() => known.value?.installDue === true && !listSeen.value);

/** Ticks a step the moment it is done; the server finds it out by itself. */
export function markStep(step: "translated" | "picked" | "levelTested"): void {
  const steps = me.value?.firstSteps;
  if (steps && steps[step] === false) steps[step] = true;
}

export function hideFirstSteps(): void {
  // The level test was one of the steps: its own invitation must not take the place of the list just put away.
  if (openSteps.value.some(({ id }) => id === "level")) hideLevelOffer();
  hidden.value = true;
  write(HIDDEN_KEY, "1");
}

/** Raised by "Translate your first word" on the start page, where the box is already in front of the learner. */
export const translateAsked = ref(0);
