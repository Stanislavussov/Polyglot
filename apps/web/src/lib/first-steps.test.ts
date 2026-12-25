import { DEFAULT_MONSTER } from "@polyglot/core/learner-profile";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import type { Me } from "./types";

const profile = { nickname: "Bagel", monster: DEFAULT_MONSTER };
const ownProfile = { ...profile, monster: { ...DEFAULT_MONSTER, body: "ghost" as const } };
const none = { setupDone: true, translated: false, picked: false, levelTested: false };
const all = { setupDone: true, translated: true, picked: true, levelTested: true };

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
    const ids = (steps: typeof none) => firstSteps({ firstSteps: steps, profile }).map(({ id }) => id);
    expect(ids(none)).toEqual(["translate", "pick", "level", "monster"]);
    expect(ids({ ...none, setupDone: false })).toEqual(["setup", "translate", "pick", "level", "monster"]);
  });

  it("leaves out what this learner cannot open", async () => {
    const { firstSteps } = await visit();
    const steps = firstSteps({ firstSteps: { ...none, picked: null, levelTested: null }, profile });
    expect(steps.map(({ id }) => id)).toEqual(["translate", "monster"]);
  });

  it("counts a monster as made once it differs from the app's own, and goes away when everything is done", async () => {
    const { firstSteps } = await visit();
    expect(firstSteps({ firstSteps: all, profile }).at(-1)).toEqual({ id: "monster", done: false });
    expect(firstSteps({ firstSteps: all, profile: ownProfile })).toEqual([]);
    expect(firstSteps({ firstSteps: null, profile })).toEqual([]);
  });

  it("ticks a step at once, and the next visit opens with it ticked", async () => {
    const first = await visit();
    first.arrive({ firstSteps: { ...none } });
    first.markStep("translated");
    expect(first.openSteps.value[0]).toEqual({ id: "translate", done: true });
    await nextTick();
    expect((await visit()).openSteps.value[0]).toEqual({ id: "translate", done: true });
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
    last.arrive({ firstSteps: { ...all, translated: false }, profile: ownProfile, installOfferDue: true });
    last.markStep("translated");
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
