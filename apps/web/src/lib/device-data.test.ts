import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { claimDevice, forgetAccountData, restoreAccountData, stashAccountData } from "./device-data";

function memoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => void store.set(key, value),
    removeItem: (key) => void store.delete(key),
    clear: () => store.clear(),
    key: (index) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  };
}

describe("account data held by the browser", () => {
  beforeEach(() => vi.stubGlobal("localStorage", memoryStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it("forgets everything one learner left behind, but keeps how this device lays out the menu", () => {
    localStorage.setItem("settings", "{}");
    localStorage.setItem("polyglot.mentor.threads", "[]");
    localStorage.setItem("polyglot.translate.history", "[]");
    localStorage.setItem("pageTitle:/translate/", "Перевод");
    localStorage.setItem("web.sidebar", '{"width":260}');

    forgetAccountData();

    expect(localStorage.length).toBe(1);
    expect(localStorage.getItem("web.sidebar")).not.toBeNull();
  });

  it("clears the previous learner's data when someone else signs in on this device", () => {
    claimDevice(1);
    localStorage.setItem("polyglot.mentor.threads", "[1]");

    claimDevice(2);

    expect(localStorage.getItem("polyglot.mentor.threads")).toBeNull();
  });

  it("sets the admin's data aside for a test account and brings it back without the test's", () => {
    localStorage.setItem("polyglot.mentor.threads", "[1]");

    stashAccountData();
    expect(localStorage.getItem("polyglot.mentor.threads")).toBeNull();
    localStorage.setItem("polyglot.translate.history", "[2]");
    restoreAccountData();

    expect(localStorage.length).toBe(1);
    expect(localStorage.getItem("polyglot.mentor.threads")).toBe("[1]");
  });

  it("keeps the data when the same learner signs back in", () => {
    claimDevice(1);
    localStorage.setItem("polyglot.mentor.threads", "[1]");

    claimDevice(1);

    expect(localStorage.getItem("polyglot.mentor.threads")).toBe("[1]");
  });
});
