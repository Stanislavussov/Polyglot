import { computed, ref } from "vue";
import { api } from "./api";
import { setOwnMonster } from "./own-monster";
import { onServerPlan } from "./server-plan";
import { rememberTriedOut } from "./tried-out";
import type { Me } from "./types";

/** The signed-in learner, shared by the shell, its menus and Settings; asked again when the server names another plan. */
export const me = ref<Me | null>(null);
/** The plan as the menus write it; empty until it is known: "Free" for a guess was read as a lost subscription. */
export const planName = computed(() => me.value?.planLabel ?? "");

/** After a failure, so one bad answer does not leave the menu without the learner for as long as the page is open. */
const RETRY_PAUSES_MS = [2_000, 10_000, 30_000];

let asked = false;
let pending: Promise<Me | null> | null = null;
let failures = 0;
/** Plans the server named since the last question. A set: the late answer of an older request must not hide a newer one. */
const named = new Set<string>();

/** After the plan changed on this page; waits for an answer already on its way, which would bring the old locks back. */
export function refreshMe(): Promise<Me | null> {
  asked = true;
  named.clear();
  const run = (pending ?? Promise.resolve(null)).then(fetchMe).then((value) => {
    if (pending === run) pending = null;
    // Only after a success: a failing server names the plan too, and would be asked without end.
    if (value) followServer();
    return value;
  });
  pending = run;
  return run;
}

export function loadMe(): Promise<Me | null> {
  return pending ?? (me.value ? Promise.resolve(me.value) : refreshMe());
}

function followServer(): void {
  if (!asked || pending) return;
  const plan = me.value?.plan;
  if ([...named].some((name) => name !== plan)) void refreshMe();
  else named.clear();
}

// The plan also changes away from this page: in the bot, in another tab, by a late bank or an admin, or by running out.
onServerPlan((plan) => {
  named.add(plan);
  followServer();
});

async function fetchMe(): Promise<Me | null> {
  try {
    const value = await api.me();
    me.value = value;
    failures = 0;
    setOwnMonster(value.profile?.monster ?? null);
    rememberTriedOut(value.access ?? {});
    return value;
  } catch {
    const pause = RETRY_PAUSES_MS[failures++];
    if (pause !== undefined) {
      setTimeout(() => {
        // Another question may have been answered, or be on its way, by now.
        if (failures > 0 && !pending) void refreshMe();
      }, pause);
    }
    return null;
  }
}
