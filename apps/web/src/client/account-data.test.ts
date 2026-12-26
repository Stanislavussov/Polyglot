import { beforeEach, describe, expect, it } from "vitest";
import { type AccountData, createAccountData } from "./account-data";

let kept: Map<string, string>;
let data: AccountData;

beforeEach(() => {
  kept = new Map();
  data = createAccountData({
    storage: {
      get: (key) => kept.get(key) ?? null,
      set(key, value) {
        if (value === null) kept.delete(key);
        else kept.set(key, value);
        return true;
      },
      keys: () => [...kept.keys()],
    },
  });
});

describe("what a learner leaves on the device", () => {
  it("forgets everything one learner left behind, but keeps how this device lays out the menu", () => {
    kept.set("settings", "{}");
    kept.set("polyglot.mentor.threads", "[]");
    kept.set("polyglot.translate.history", "[]");
    kept.set("pageTitle:/translate/", "Перевод");
    kept.set("web.sidebar", '{"width":260}');

    data.forget();

    expect(kept.size).toBe(1);
    expect(kept.has("web.sidebar")).toBe(true);
  });

  it("clears the previous learner's data when someone else signs in on this device", () => {
    data.claim(1);
    kept.set("polyglot.mentor.threads", "[1]");

    data.claim(2);

    expect(kept.has("polyglot.mentor.threads")).toBe(false);
  });

  it("sets the admin's data aside for a test account and brings it back without the test's", () => {
    kept.set("polyglot.mentor.threads", "[1]");

    data.stash();
    expect(kept.has("polyglot.mentor.threads")).toBe(false);
    kept.set("polyglot.translate.history", "[2]");
    data.restore();

    expect(kept.size).toBe(1);
    expect(kept.get("polyglot.mentor.threads")).toBe("[1]");
  });

  it("keeps the data when the same learner signs back in", () => {
    data.claim(1);
    kept.set("polyglot.mentor.threads", "[1]");

    data.claim(1);

    expect(kept.get("polyglot.mentor.threads")).toBe("[1]");
  });

  it("clears one test account for another, and what the admin set aside waits on", () => {
    kept.set("polyglot.mentor.threads", "[1]");
    data.stash();
    kept.set("polyglot.mentor.threads", "[2]");

    data.forgetTest();
    expect(kept.has("polyglot.mentor.threads")).toBe(false);
    data.restore();

    expect(kept.get("polyglot.mentor.threads")).toBe("[1]");
  });
});
