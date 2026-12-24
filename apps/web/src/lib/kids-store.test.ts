/**
 * Spec — a child's saved way:
 *
 * 1. What was saved before repeats went by days still opens: the same stickers, the same place in the course, and
 *    everything known waits to be repeated.
 * 2. A saved lesson that this version can no longer play is dropped, the rest stays.
 * 3. Something unreadable means a beginning, not an error.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { KIDS_LESSONS } from "./kids-content";
import { loadKids, saveKids } from "./kids-store";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  });
});
afterEach(() => vi.unstubAllGlobals());

it("opens what was saved when every fifth lesson was a review", () => {
  store.set("polyglot.kids", JSON.stringify({ done: 11, knowledge: { cat: { good: 2, at: 7 } } }));
  // Lessons 5 and 10 of the eleven only repeated.
  expect(loadKids()).toMatchObject({ done: 11, next: 9, lastDay: null, knowledge: { cat: { good: 2, due: 0 } } });
  store.set("polyglot.kids", JSON.stringify({ done: 200, knowledge: { cat: { good: 2, at: 7 } } }));
  expect(loadKids().next).toBe(KIDS_LESSONS.length);
});

it("drops a saved lesson with a word that is gone and keeps the rest", () => {
  const lesson = (item: string) => ({
    day: 1,
    isNew: true,
    steps: [{ type: "meet" as const, item }],
    index: 0,
    played: [],
  });
  const progress = { done: 1, next: 1, lastDay: 1, today: 1, knowledge: { cat: { good: 1, due: 2 } } };
  saveKids({ ...progress, unfinished: lesson("cat") });
  expect(loadKids().unfinished).toEqual(lesson("cat"));
  saveKids({ ...progress, unfinished: lesson("dragonfruit") });
  expect(loadKids()).toEqual({ ...progress, unfinished: null });
});

it("begins from the start when nothing can be read", () => {
  store.set("polyglot.kids", "{");
  expect(loadKids()).toMatchObject({ done: 0, next: 0, knowledge: {} });
});
