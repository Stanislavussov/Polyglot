import { DEFAULT_MONSTER, type Monster } from "@polyglot/core/learner-profile";
import { beforeEach, describe, expect, it } from "vitest";
import { createOwnMonster, type OwnMonster } from "./own-monster";

const PEAR: Monster = { ...DEFAULT_MONSTER, body: "pear" };

describe("the learner's own monster on this device", () => {
  let stored: Map<string, string>;
  /** Another visit on the same device. */
  const visit = (): OwnMonster =>
    createOwnMonster({
      storage: {
        get: (key) => stored.get(key) ?? null,
        set(key, value) {
          if (value === null) stored.delete(key);
          else stored.set(key, value);
          return true;
        },
      },
    });
  beforeEach(() => {
    stored = new Map();
  });

  it("is there on the next visit before the server answers", () => {
    visit().choose(PEAR);
    const next = visit();
    next.restore();
    expect(next.get().monster).toEqual(PEAR);
  });

  it("is the app's again once the account has none, or has the app's one", () => {
    for (const monster of [null, DEFAULT_MONSTER]) {
      const own = visit();
      own.choose(PEAR);
      own.choose(monster);
      expect(own.get().monster).toBeNull();
      expect(stored.size).toBe(0);
    }
  });

  it("survives a damaged copy", () => {
    stored.set("web.monster", "{oops");
    const own = visit();
    own.restore();
    expect(own.get().monster).toBeNull();
  });
});
