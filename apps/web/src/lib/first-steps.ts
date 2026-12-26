import { DEFAULT_MONSTER } from "@polyglot/core/learner-profile";
import { computed, ref, watch } from "vue";
import { me } from "../vue/me";
import { sameMonster } from "../vue/own-monster";
import { reminders } from "../vue/settings";
import { browserZone } from "./browser-zone";
import { hideLevelOffer } from "./level-offer";
import type { Me, NotificationSettings } from "./types";

// Named anew when its shape changes: a list kept by an older page is not read.
const CACHE_KEY = "web.firstSteps.4";
const HIDDEN_KEY = "web.firstSteps.hidden";

export type FirstStepId = "setup" | "path" | "reminders" | "pick" | "monster";
/** In the list. */
export const STEP_LABEL: Record<FirstStepId, string> = {
  setup: "web.firstSteps.setup",
  path: "web.firstSteps.plan",
  reminders: "web.firstSteps.reminders",
  pick: "web.firstSteps.pick",
  monster: "web.firstSteps.monster",
};

export interface FirstStep {
  id: FirstStepId;
  done: boolean;
}
type Reminders = Pick<NotificationSettings, "enabled" | "times" | "timezone">;
type Account = Pick<Me, "firstSteps" | "profile" | "installOfferDue">;

/**
 * Whether the reminders are this learner's own choice: turned off, or a time picked (no time means "never picked").
 * UTC is what an account starts with, so on a device elsewhere it means the zone was never asked.
 */
function remindersSet({ enabled, times, timezone }: Reminders): boolean {
  const zone = browserZone();
  return !enabled || (times.length > 0 && (timezone !== "UTC" || zone === null || zone === "UTC"));
}

/**
 * Each step is a thing worth doing, not a tour of buttons; what this learner cannot open is left out. Empty when
 * nothing is left to do. The setup is listed only for whoever skipped it.
 */
export function firstSteps({ firstSteps: account, profile }: Account, reminders: Reminders | null): FirstStep[] {
  if (!account) return [];
  const steps: FirstStep[] = account.setupDone ? [] : [{ id: "setup", done: false }];
  // One step from the choice to the plan: the level is a part of it, asked only of those who chose the Ascent.
  // Missing in the answer of a server older than this page.
  if (typeof account.planBegun === "boolean")
    steps.push({ id: "path", done: account.planBegun && account.levelTested !== false });
  if (reminders) steps.push({ id: "reminders", done: remindersSet(reminders) });
  if (account.picked !== null) steps.push({ id: "pick", done: account.picked });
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
  me.value
    ? {
        steps: firstSteps(me.value, reminders.value),
        installDue: me.value.installOfferDue === true,
      }
    : cached,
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
export function markStep(step: "picked" | "levelTested" | "planBegun"): void {
  const learner = me.value;
  if (learner?.firstSteps?.[step] === false)
    me.value = { ...learner, firstSteps: { ...learner.firstSteps, [step]: true } };
}

export function hideFirstSteps(): void {
  // The level test was one of the steps: its own invitation must not take the place of the list just put away.
  if (openSteps.value.some(({ id }) => id === "path")) hideLevelOffer();
  hidden.value = true;
  write(HIDDEN_KEY, "1");
}

/** For a sheet the list opened: the list is closed by now, so back to its button, which goes away with the last step. */
export function returnToFirstSteps(event: Event): void {
  event.preventDefault();
  (document.getElementById("first-steps") ?? document.querySelector("main"))?.focus();
}
