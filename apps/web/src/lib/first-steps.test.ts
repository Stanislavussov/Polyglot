import { DEFAULT_MONSTER } from "@polyglot/core/learner-profile";
import { describe, expect, it } from "vitest";
import { accountSteps, firstSteps } from "./first-steps";

const profile = { nickname: "Bagel", monster: DEFAULT_MONSTER };
const left = { setup: false, monster: false };

describe("first steps", () => {
  it("counts a monster as made once it differs from the app's own", () => {
    expect(accountSteps({ firstSteps: { setupDone: true }, profile })).toEqual({ setup: true, monster: false });
    const own = { ...profile, monster: { ...DEFAULT_MONSTER, body: "ghost" as const } };
    expect(accountSteps({ firstSteps: { setupDone: true }, profile: own })).toEqual({ setup: true, monster: true });
    expect(accountSteps({ firstSteps: null, profile })).toBeNull();
  });

  it("offers to install only where that is possible and was not declined for good", () => {
    const ids = (kind: "ios-safari" | "unsupported", never = false) =>
      firstSteps(left, { kind, offer: { never } }).map(({ id }) => id);
    expect(ids("ios-safari")).toEqual(["setup", "monster", "install"]);
    expect(ids("unsupported")).toEqual(["setup", "monster"]);
    expect(ids("ios-safari", true)).toEqual(["setup", "monster"]);
  });

  it("goes away when everything is done", () => {
    expect(firstSteps({ setup: true, monster: true }, { kind: "none", offer: {} })).toEqual([]);
    expect(firstSteps(left, { kind: "none", offer: {} }).at(-1)).toEqual({ id: "install", done: true });
  });
});
