import { DEFAULT_MONSTER } from "@polyglot/core/learner-profile";
import { browserZone } from "../lib/browser-zone";
import type { Me, NotificationSettings } from "../lib/types";
import type { Learner } from "./learner";
import { sameMonster } from "./own-monster";
import type { DeviceStorage } from "./ports";
import { remindersOf, type SettingsScreen } from "./settings";
import { createStore, type Store } from "./store";

// Named anew when its shape changes: a list kept by an older page is not read.
const CACHE_KEY = "web.firstSteps.4";
const HIDDEN_KEY = "web.firstSteps.hidden";
const OFFER_CACHE_KEY = "web.levelOffer";
const OFFER_HIDDEN_KEY = "web.levelOffer.hidden";

export type FirstStepId = "setup" | "path" | "reminders" | "pick" | "monster";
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
export function firstStepsOf({ firstSteps: account, profile }: Account, reminders: Reminders | null): FirstStep[] {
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

export interface FirstSteps
  extends Store<{
    /** Put away on this device. */
    hidden: boolean;
    offerHidden: boolean;
    /** The visit that ends the list, done or put away, does not put another request in its place. */
    listSeen: boolean;
  }> {
  open: () => readonly FirstStep[];
  /** The app is offered to someone who already uses the site: some days in, and with the first steps behind them. */
  installOfferDue: () => boolean;
  /** The start page invites to the level test until it is taken, or the invitation is put away on this device. */
  levelOffered: () => boolean;
  /** Ticks a step the moment it is done; the server finds it out by itself. */
  mark: (step: "picked" | "levelTested" | "planBegun") => void;
  hide: () => void;
  hideLevelOffer: () => void;
}

export function createFirstSteps(ports: {
  learner: Pick<Learner, "get" | "subscribe" | "change">;
  settings: Pick<SettingsScreen, "get" | "subscribe">;
  storage: DeviceStorage;
}): FirstSteps {
  const { learner, settings, storage } = ports;
  const { get, set, subscribe } = createStore({
    hidden: storage.get(HIDDEN_KEY) !== null,
    offerHidden: storage.get(OFFER_HIDDEN_KEY) !== null,
    listSeen: false,
  });

  // A repeat visit draws the page before the account arrives: what was last known keeps the page from moving then.
  function restore(): Known | null {
    try {
      return JSON.parse(storage.get(CACHE_KEY) ?? "null") as Known | null;
    } catch {
      return null;
    }
  }
  const cached = restore();
  const offeredBefore = storage.get(OFFER_CACHE_KEY) === "1";

  function known(): Known | null {
    const { me } = learner.get();
    if (!me) return cached;
    return { steps: firstStepsOf(me, remindersOf(settings.get())), installDue: me.installOfferDue === true };
  }
  const open = () => (get().hidden ? [] : (known()?.steps ?? []));

  function follow(): void {
    const { me } = learner.get();
    if (me) {
      storage.set(CACHE_KEY, JSON.stringify(known()));
      storage.set(OFFER_CACHE_KEY, me.offersLevelTest === true ? "1" : "0");
    }
    if (!get().listSeen && open().length > 0) set({ listSeen: true });
  }
  learner.subscribe(follow);
  settings.subscribe(follow);
  follow();

  function hideLevelOffer(): void {
    set({ offerHidden: true });
    storage.set(OFFER_HIDDEN_KEY, "1");
  }

  return {
    get,
    subscribe,
    open,
    installOfferDue: () => !get().listSeen && known()?.installDue === true,
    levelOffered() {
      const { me } = learner.get();
      return !get().offerHidden && (me ? me.offersLevelTest === true : offeredBefore);
    },
    mark(step) {
      const { me } = learner.get();
      if (me?.firstSteps?.[step] === false) learner.change({ ...me, firstSteps: { ...me.firstSteps, [step]: true } });
    },
    hide() {
      // The level test was one of the steps: its own invitation must not take the place of the list just put away.
      if (open().some(({ id }) => id === "path")) hideLevelOffer();
      set({ hidden: true });
      storage.set(HIDDEN_KEY, "1");
    },
    hideLevelOffer,
  };
}
