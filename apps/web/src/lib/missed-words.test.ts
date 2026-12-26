/**
 * Spec — words missed in one word game, on their way to another:
 *
 * 1. They are dealt at the next opening of that game only, once, in the language they were played in.
 * 2. A saved word goes by its entry, a ready-made one by its own name.
 * 3. Another game does not take them. A link followed long ago, something unreadable or a closed storage is no words at all.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { handOver, takeMissed } from "./missed-words";

const KEY = "polyglot.missedWords";
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.useFakeTimers({ now: new Date("2026-12-26T12:00:00") });
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const words = [{ entryId: 11 }, { entryId: 12, starterId: "bottle" }, { entryId: null, starterId: "tree" }];

it("hands the words over to the next opening of that game, once", () => {
  handOver("feed", "de", words);
  expect(takeMissed("snake")).toBeNull();
  expect(takeMissed("feed")).toEqual({ language: "de", again: [11, 12], againStarters: ["tree"] });
  expect(takeMissed("feed")).toBeNull();
});

it("forgets them when the game was not opened soon", () => {
  handOver("feed", "de", words);
  vi.advanceTimersByTime(3 * 60_000);
  expect(takeMissed("feed")).toBeNull();
});

it.each([
  "{",
  "null",
  '"x"',
  '{"to":"feed"}',
  '{"to":"feed","at":1798286400000,"language":"de","again":3}',
])("takes %s for no words", (kept) => {
  store.set(KEY, kept);
  expect(takeMissed("feed")).toBeNull();
});

it("lets the game open as usual with the storage closed", () => {
  vi.stubGlobal("localStorage", undefined);
  handOver("feed", "de", words);
  expect(takeMissed("feed")).toBeNull();
});
