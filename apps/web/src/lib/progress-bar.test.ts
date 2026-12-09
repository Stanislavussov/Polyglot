import { describe, expect, it } from "vitest";
import {
  barText,
  GOAL_TEXT_KEY,
  isSnoozed,
  PROGRESS_BAR_KEY,
  PROGRESS_BAR_SNOOZE_MS,
  readSnoozed,
  rememberedGoal,
  rememberGoal,
  restore,
  snooze,
} from "./progress-bar";

const NOW = 1_800_000_000_000;

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

const throwing = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
  removeItem: () => {
    throw new Error("blocked");
  },
};

describe("isSnoozed", () => {
  it("hides the bar for a month after a dismissal, then shows it again", () => {
    expect(isSnoozed(String(NOW), NOW)).toBe(true);
    expect(isSnoozed(String(NOW - PROGRESS_BAR_SNOOZE_MS + 1), NOW)).toBe(true);
    expect(isSnoozed(String(NOW - PROGRESS_BAR_SNOOZE_MS), NOW)).toBe(false);
  });

  it("shows the bar for a missing, garbage or future value", () => {
    for (const raw of [null, "", "true", "NaN", String(NOW + 1000)]) expect(isSnoozed(raw, NOW)).toBe(false);
  });
});

describe("snooze and restore", () => {
  it("stores the dismissal under one key and brings the bar back on demand", () => {
    const storage = memoryStorage();

    snooze(storage, NOW);
    expect(storage.getItem(PROGRESS_BAR_KEY)).toBe(String(NOW));
    expect(readSnoozed(storage, NOW + 1000)).toBe(true);

    restore(storage);
    expect(readSnoozed(storage, NOW + 1000)).toBe(false);
  });

  it("shows the bar when storage is blocked", () => {
    expect(readSnoozed(throwing, NOW)).toBe(false);
    expect(() => snooze(throwing, NOW)).not.toThrow();
    expect(() => restore(throwing)).not.toThrow();
    expect(readSnoozed(null, NOW)).toBe(false);
  });
});

describe("barText", () => {
  it("drops the leading pointer emoji and keeps the rest", () => {
    expect(barText("👉 Пара карточек сегодня держит ваш ритм.")).toBe("Пара карточек сегодня держит ваш ритм.");
    expect(barText("Неделя в ритме: 3/5")).toBe("Неделя в ритме: 3/5");
  });
});

describe("rememberGoal and rememberedGoal", () => {
  it("keeps the last bar text for the next page load, so the bar is there from the first frame", () => {
    const storage = memoryStorage();
    rememberGoal(storage, "3 more reviews today");
    expect(storage.getItem(GOAL_TEXT_KEY)).toBe("3 more reviews today");
    expect(rememberedGoal(storage)).toBe("3 more reviews today");
  });

  it("forgets it once the server has no goal to show", () => {
    const storage = memoryStorage();
    rememberGoal(storage, "3 more reviews today");
    rememberGoal(storage, null);
    expect(rememberedGoal(storage)).toBeNull();
  });

  it("treats blocked storage and an empty value as nothing remembered", () => {
    expect(() => rememberGoal(throwing, "x")).not.toThrow();
    expect(rememberedGoal(throwing)).toBeNull();
    expect(rememberedGoal(null)).toBeNull();
    const storage = memoryStorage();
    storage.setItem(GOAL_TEXT_KEY, "  ");
    expect(rememberedGoal(storage)).toBeNull();
  });
});
