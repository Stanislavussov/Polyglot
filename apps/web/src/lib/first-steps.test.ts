import { DEFAULT_MONSTER } from "@polyglot/core/learner-profile";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import type { Me } from "./types";

const profile = { nickname: "Bagel", monster: DEFAULT_MONSTER };
const ownProfile = { ...profile, monster: { ...DEFAULT_MONSTER, body: "ghost" as const } };
const none = { setupDone: true, picked: false, levelTested: false, planBegun: false };
const unset = { enabled: true, times: [], timezone: "UTC" };
const chosen = { enabled: true, times: ["19:00"], timezone: "Europe/Prague" };
const all = { setupDone: true, picked: true, levelTested: true, planBegun: true };

// The module remembers the visit, so every test is a visit of its own.
async function visit() {
  vi.resetModules();
  const steps = await import("./first-steps");
  const { me } = await import("./me-store");
  const arrive = (learner: Partial<Me>) => {
    me.value = { profile, ...learner } as Me;
  };
  return { ...steps, me, arrive };
}

beforeEach(() => {
  const stored = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  });
});

describe("first steps", () => {
  it("lists things to do, and never installing the app", async () => {
    const { firstSteps } = await visit();
    const ids = (steps: typeof none) => firstSteps({ firstSteps: steps, profile }, unset).map(({ id }) => id);
    expect(ids(none)).toEqual(["path", "reminders", "pick", "monster"]);
    expect(ids({ ...none, setupDone: false })).toEqual(["setup", "path", "reminders", "pick", "monster"]);
  });

  it("leaves out what this learner cannot open", async () => {
    const { firstSteps } = await visit();
    const steps = firstSteps(
      { firstSteps: { ...none, picked: null, levelTested: null, planBegun: null }, profile },
      unset,
    );
    expect(steps.map(({ id }) => id)).toEqual(["reminders", "monster"]);
  });

  it("counts a monster as made once it differs from the app's own, and goes away when everything is done", async () => {
    const { firstSteps } = await visit();
    expect(firstSteps({ firstSteps: all, profile }, chosen).at(-1)).toEqual({ id: "monster", done: false });
    expect(firstSteps({ firstSteps: all, profile: ownProfile }, chosen)).toEqual([]);
    expect(firstSteps({ firstSteps: null, profile }, unset)).toEqual([]);
  });

  it("asks for reminders until a time and a zone are chosen, or they are turned off", async () => {
    vi.stubEnv("TZ", "Europe/Prague");
    const { firstSteps } = await visit();
    const done = (reminders: typeof chosen) =>
      firstSteps({ firstSteps: none, profile }, reminders).find(({ id }) => id === "reminders")?.done;
    expect(done(unset)).toBe(false);
    expect(done({ ...chosen, times: [] })).toBe(false);
    expect(done({ ...chosen, timezone: "UTC" })).toBe(false);
    expect(done(chosen)).toBe(true);
    expect(done({ ...unset, enabled: false })).toBe(true);
    vi.stubEnv("TZ", "UTC");
    expect(done({ ...chosen, timezone: "UTC" })).toBe(true);
    vi.unstubAllEnvs();
  });

  it("ticks a step at once, and the next visit opens with it ticked", async () => {
    const first = await visit();
    first.arrive({ firstSteps: { ...none, planBegun: true } });
    first.markStep("levelTested");
    expect(first.openSteps.value[0]).toEqual({ id: "path", done: true });
    await nextTick();
    expect((await visit()).openSteps.value[0]).toEqual({ id: "path", done: true });
  });

  it("ends the way to study with the choice alone, or with the level once the Ascent is chosen", async () => {
    const { firstSteps } = await visit();
    const done = (chosen: Partial<Me["firstSteps"]>) =>
      firstSteps({ firstSteps: { ...none, ...chosen }, profile }, unset).find(({ id }) => id === "path")?.done;
    expect(done({ planBegun: true, levelTested: false })).toBe(false);
    expect(done({ planBegun: false, levelTested: true })).toBe(false);
    expect(done({ planBegun: true, levelTested: true })).toBe(true);
    expect(done({ planBegun: true, levelTested: null })).toBe(true);
  });
});

describe("the offer to install the app", () => {
  it("waits while the first steps are open and while the account is new", async () => {
    const { arrive, installOfferDue } = await visit();
    expect(installOfferDue.value).toBe(false);
    arrive({ firstSteps: { ...none }, installOfferDue: true });
    expect(installOfferDue.value).toBe(false);
    const other = await visit();
    other.arrive({ firstSteps: { ...all }, profile: ownProfile, installOfferDue: false });
    expect(other.installOfferDue.value).toBe(false);
  });

  it("comes on the visit after the last step", async () => {
    const last = await visit();
    last.arrive({ firstSteps: { ...all, picked: false }, profile: ownProfile, installOfferDue: true });
    last.markStep("picked");
    expect(last.openSteps.value).toEqual([]);
    expect(last.installOfferDue.value).toBe(false);
    await nextTick();
    expect((await visit()).installOfferDue.value).toBe(true);
  });

  it("comes on the visit after the list was put away, without the level test in its place", async () => {
    const closing = await visit();
    closing.arrive({ firstSteps: { ...none }, offersLevelTest: true, installOfferDue: true });
    closing.hideFirstSteps();
    expect(closing.installOfferDue.value).toBe(false);
    await nextTick();
    const next = await visit();
    next.arrive({ firstSteps: { ...none }, offersLevelTest: true, installOfferDue: true });
    expect(next.openSteps.value).toEqual([]);
    expect(next.installOfferDue.value).toBe(true);
    expect((await import("./level-offer")).levelOffered.value).toBe(false);
  });

  it("does not wait for someone who came long ago", async () => {
    const { arrive, installOfferDue } = await visit();
    arrive({ firstSteps: null, installOfferDue: true });
    expect(installOfferDue.value).toBe(true);
  });
});
