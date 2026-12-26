import type { Me } from "../lib/types";
import type { Api } from "./api";
import type { OwnMonster } from "./own-monster";
import type { ServerPlan } from "./ports";
import { createStore, type Store } from "./store";
import type { TriedOut } from "./tried-out";

export interface LearnerState {
  me: Me | null;
}

/** The signed-in learner, shared by every screen; asked again when the server names another plan. */
export interface Learner extends Store<LearnerState> {
  /** After the plan changed on this page; waits for an answer already on its way, which would bring the old locks back. */
  refresh: () => Promise<Me | null>;
  load: () => Promise<Me | null>;
  /** What this page already knows better than the last answer. */
  change: (me: Me | null) => void;
}

/** After a failure, so one bad answer does not leave the menu without the learner for as long as the page is open. */
const RETRY_PAUSES_MS = [2_000, 10_000, 30_000];

export function createLearner(ports: {
  api: Pick<Api, "me">;
  serverPlan: ServerPlan;
  ownMonster: Pick<OwnMonster, "choose">;
  triedOut: Pick<TriedOut, "remember">;
}): Learner {
  const { api, serverPlan, ownMonster, triedOut } = ports;
  const { get, set, subscribe } = createStore<LearnerState>({ me: null });
  let asked = false;
  let pending: Promise<Me | null> | null = null;
  let failures = 0;
  /** Plans the server named since the last question. A set: the late answer of an older request must not hide a newer one. */
  const named = new Set<string>();

  function refresh(): Promise<Me | null> {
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

  function followServer(): void {
    if (!asked || pending) return;
    const plan = get().me?.plan;
    if ([...named].some((name) => name !== plan)) void refresh();
    else named.clear();
  }

  // The plan also changes away from this page: in the bot, in another tab, by a late bank or an admin, or by running out.
  serverPlan.follow((plan) => {
    named.add(plan);
    followServer();
  });

  async function fetchMe(): Promise<Me | null> {
    try {
      const me = await api.me();
      set({ me });
      failures = 0;
      ownMonster.choose(me.profile?.monster ?? null);
      triedOut.remember(me.access ?? {});
      return me;
    } catch {
      const pause = RETRY_PAUSES_MS[failures++];
      if (pause !== undefined) {
        setTimeout(() => {
          // Another question may have been answered, or be on its way, by now.
          if (failures > 0 && !pending) void refresh();
        }, pause);
      }
      return null;
    }
  }

  return {
    get,
    subscribe,
    refresh,
    load() {
      const { me } = get();
      return pending ?? (me ? Promise.resolve(me) : refresh());
    },
    change: (me) => set({ me }),
  };
}
