import { DEFAULT_MONSTER, type Monster } from "@polyglot/core/learner-profile";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ownMonster, restoreOwnMonster, setOwnMonster } from "./own-monster";

const PEAR: Monster = { ...DEFAULT_MONSTER, body: "pear" };

describe("the learner's own monster on this device", () => {
  let stored: Map<string, string>;
  beforeEach(() => {
    stored = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key),
    });
    ownMonster.value = null;
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is there on the next visit before the server answers", () => {
    setOwnMonster(PEAR);
    ownMonster.value = null;
    restoreOwnMonster();
    expect(ownMonster.value).toEqual(PEAR);
  });

  it("is the app's again once the account has none, or has the app's one", () => {
    for (const monster of [null, DEFAULT_MONSTER]) {
      setOwnMonster(PEAR);
      setOwnMonster(monster);
      expect(ownMonster.value).toBeNull();
      expect(stored.size).toBe(0);
    }
  });

  it("survives a damaged copy", () => {
    stored.set("web.monster", "{oops");
    restoreOwnMonster();
    expect(ownMonster.value).toBeNull();
  });
});
