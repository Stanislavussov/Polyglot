/** Spec — a store hands out a new object on every change, tells whoever listens, and forgets who left. */
import { expect, it, vi } from "vitest";
import { createStore } from "./store";

it("tells its listeners about a change until they leave", () => {
  const store = createStore({ count: 0, name: "a" });
  const before = store.get();
  const listener = vi.fn();
  const leave = store.subscribe(listener);
  store.set({ count: 1 });
  expect(store.get()).toEqual({ count: 1, name: "a" });
  expect(store.get()).not.toBe(before);
  leave();
  store.set({ count: 2 });
  expect(listener).toHaveBeenCalledTimes(1);
});
