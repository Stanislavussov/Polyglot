import { DEFAULT_MONSTER } from "@polyglot/core/learner-profile";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Me } from "../lib/types";
import { createFirstSteps, firstStepsOf } from "./first-steps";
import type { DeviceStorage } from "./ports";
import type { SettingsScreen } from "./settings";
import { createStore } from "./store";

const profile = { nickname: "Bagel", monster: DEFAULT_MONSTER };
const ownProfile = { ...profile, monster: { ...DEFAULT_MONSTER, body: "ghost" as const } };
const none = { setupDone: true, picked: false, levelTested: false, planBegun: false };
const unset = { enabled: true, times: [], timezone: "UTC" };
const chosen = { enabled: true, times: ["19:00"], timezone: "Europe/Prague" };
const all = { setupDone: true, picked: true, levelTested: true, planBegun: true };

const kept = new Map<string, string>();
const storage: DeviceStorage = {
  get: (key) => kept.get(key) ?? null,
  set: (key, value) => (value === null ? kept.delete(key) : Boolean(kept.set(key, value))),
};

/** What was seen is remembered for the visit, so every one of them is made anew. */
function visit() {
  const learner = createStore<{ me: Me | null }>({ me: null });
  const change = (me: Me | null) => learner.set({ me });
  const steps = createFirstSteps({
    storage,
    learner: { get: learner.get, subscribe: learner.subscribe, change },
    settings: {
      get: () => ({ settings: null }) as ReturnType<SettingsScreen["get"]>,
      subscribe: () => () => undefined,
    },
  });
  return { ...steps, arrive: (over: Partial<Me>) => change({ profile, ...over } as Me) };
}

beforeEach(() => kept.clear());

describe("first steps", () => {
  it("lists things to do, and never installing the app", () => {
    const ids = (steps: typeof none) => firstStepsOf({ firstSteps: steps, profile }, unset).map(({ id }) => id);
    expect(ids(none)).toEqual(["path", "reminders", "pick", "monster"]);
    expect(ids({ ...none, setupDone: false })).toEqual(["setup", "path", "reminders", "pick", "monster"]);
  });

  it("leaves out what this learner cannot open", () => {
    const steps = firstStepsOf(
      { firstSteps: { ...none, picked: null, levelTested: null, planBegun: null }, profile },
      unset,
    );
    expect(steps.map(({ id }) => id)).toEqual(["reminders", "monster"]);
  });

  it("counts a monster as made once it differs from the app's own, and goes away when everything is done", () => {
    expect(firstStepsOf({ firstSteps: all, profile }, chosen).at(-1)).toEqual({ id: "monster", done: false });
    expect(firstStepsOf({ firstSteps: all, profile: ownProfile }, chosen)).toEqual([]);
    expect(firstStepsOf({ firstSteps: null, profile }, unset)).toEqual([]);
  });

  it("asks for reminders until a time and a zone are chosen, or they are turned off", () => {
    vi.stubEnv("TZ", "Europe/Prague");
    const done = (reminders: typeof chosen) =>
      firstStepsOf({ firstSteps: none, profile }, reminders).find(({ id }) => id === "reminders")?.done;
    expect(done(unset)).toBe(false);
    expect(done({ ...chosen, times: [] })).toBe(false);
    expect(done({ ...chosen, timezone: "UTC" })).toBe(false);
    expect(done(chosen)).toBe(true);
    expect(done({ ...unset, enabled: false })).toBe(true);
    vi.stubEnv("TZ", "UTC");
    expect(done({ ...chosen, timezone: "UTC" })).toBe(true);
    vi.unstubAllEnvs();
  });

  it("ticks a step at once, and the next visit opens with it ticked", () => {
    const first = visit();
    first.arrive({ firstSteps: { ...none, planBegun: true } });
    first.mark("levelTested");
    expect(first.open()[0]).toEqual({ id: "path", done: true });
    expect(visit().open()[0]).toEqual({ id: "path", done: true });
  });

  it("ends the way to study with the choice alone, or with the level once the Ascent is chosen", () => {
    const done = (chosen: Partial<Me["firstSteps"]>) =>
      firstStepsOf({ firstSteps: { ...none, ...chosen }, profile }, unset).find(({ id }) => id === "path")?.done;
    expect(done({ planBegun: true, levelTested: false })).toBe(false);
    expect(done({ planBegun: false, levelTested: true })).toBe(false);
    expect(done({ planBegun: true, levelTested: true })).toBe(true);
    expect(done({ planBegun: true, levelTested: null })).toBe(true);
  });
});

describe("the offer to install the app", () => {
  it("waits while the first steps are open and while the account is new", () => {
    const { arrive, installOfferDue } = visit();
    expect(installOfferDue()).toBe(false);
    arrive({ firstSteps: { ...none }, installOfferDue: true });
    expect(installOfferDue()).toBe(false);
    const other = visit();
    other.arrive({ firstSteps: { ...all }, profile: ownProfile, installOfferDue: false });
    expect(other.installOfferDue()).toBe(false);
  });

  it("comes on the visit after the last step", () => {
    const last = visit();
    last.arrive({ firstSteps: { ...all, picked: false }, profile: ownProfile, installOfferDue: true });
    last.mark("picked");
    expect(last.open()).toEqual([]);
    expect(last.installOfferDue()).toBe(false);
    expect(visit().installOfferDue()).toBe(true);
  });

  it("comes on the visit after the list was put away, without the level test in its place", () => {
    const closing = visit();
    closing.arrive({ firstSteps: { ...none }, offersLevelTest: true, installOfferDue: true });
    closing.hide();
    expect(closing.installOfferDue()).toBe(false);
    const next = visit();
    next.arrive({ firstSteps: { ...none }, offersLevelTest: true, installOfferDue: true });
    expect(next.open()).toEqual([]);
    expect(next.installOfferDue()).toBe(true);
    expect(next.levelOffered()).toBe(false);
  });

  it("does not wait for someone who came long ago", () => {
    const { arrive, installOfferDue } = visit();
    arrive({ firstSteps: null, installOfferDue: true });
    expect(installOfferDue()).toBe(true);
  });
});
