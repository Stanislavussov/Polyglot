/**
 * Spec — words missed in one word game, on their way to another:
 *
 * 1. They are dealt at the next opening of that game only, once, in the language they were played in.
 * 2. A saved word goes by its entry, a ready-made one by its own name.
 * 3. Another game does not take them. A link followed long ago, something unreadable or a closed storage is no words at all.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CLOSED, keptIn } from "../../test/client-of";
import { handOver, takeMissed } from "./missed-words";

const KEY = "polyglot.missedWords";
const kept = new Map<string, string>();
const storage = keptIn(kept);
beforeEach(() => {
  kept.clear();
  vi.useFakeTimers({ now: new Date("2026-12-26T12:00:00") });
});
afterEach(() => vi.useRealTimers());

const words = [{ entryId: 11 }, { entryId: 12, starterId: "bottle" }, { entryId: null, starterId: "tree" }];

it("hands the words over to the next opening of that game, once", () => {
  handOver(storage, "feed", "de", words);
  expect(takeMissed(storage, "snake")).toBeNull();
  expect(takeMissed(storage, "feed")).toEqual({ language: "de", again: [11, 12], againStarters: ["tree"] });
  expect(takeMissed(storage, "feed")).toBeNull();
});

it("forgets them when the game was not opened soon", () => {
  handOver(storage, "feed", "de", words);
  vi.advanceTimersByTime(3 * 60_000);
  expect(takeMissed(storage, "feed")).toBeNull();
});

it.each([
  "{",
  "null",
  '"x"',
  '{"to":"feed"}',
  '{"to":"feed","at":1798286400000,"language":"de","again":3}',
])("takes %s for no words", (words) => {
  kept.set(KEY, words);
  expect(takeMissed(storage, "feed")).toBeNull();
});

it("lets the game open as usual with the storage closed", () => {
  handOver(CLOSED, "feed", "de", words);
  expect(takeMissed(CLOSED, "feed")).toBeNull();
});
