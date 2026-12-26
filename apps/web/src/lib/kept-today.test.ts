/**
 * Spec — what is kept on the device for a day:
 * 1. It is read back the same day, also after a reload, and is gone the next.
 * 2. Null forgets it. Something unreadable, or a browser that keeps nothing, is nothing kept, never an error.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keptToday } from "./kept-today";

const KEY = "web.test";

beforeEach(() => {
  const stored = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  });
  vi.useFakeTimers({ now: new Date(2026, 11, 26, 13, 51) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("kept for a day", () => {
  it("is there until midnight", () => {
    keptToday<number[]>(KEY).write([1, 2]);
    vi.setSystemTime(new Date(2026, 11, 26, 23, 59));
    expect(keptToday<number[]>(KEY).read()).toEqual([1, 2]);
    vi.setSystemTime(new Date(2026, 11, 27, 0, 1));
    expect(keptToday<number[]>(KEY).read()).toBeNull();
  });

  it("is forgotten when told so", () => {
    const kept = keptToday<string>(KEY);
    kept.write("a");
    kept.write(null);
    expect(kept.read()).toBeNull();
  });

  it("is nothing when unreadable or when storage is off", () => {
    localStorage.setItem(KEY, "{");
    expect(keptToday(KEY).read()).toBeNull();
    vi.stubGlobal("localStorage", undefined);
    const kept = keptToday(KEY);
    expect(() => kept.write(1)).not.toThrow();
    expect(kept.read()).toBeNull();
  });
});
