import { describe, expect, it } from "vitest";
import { isNight } from "./telling.js";

describe("isNight", () => {
  it("goes by the learner's own clock, from ten in the evening until eight", () => {
    const evening = new Date("2026-12-24T21:30:00Z");
    expect(isNight(evening, "UTC")).toBe(false);
    expect(isNight(evening, "Europe/Prague")).toBe(true);
    expect(isNight(evening, "America/New_York")).toBe(false);
    expect(isNight(new Date("2026-12-25T07:59:00Z"), "UTC")).toBe(true);
    expect(isNight(new Date("2026-12-25T08:00:00Z"), "UTC")).toBe(false);
    expect(isNight(new Date("2026-12-25T00:10:00Z"), "UTC")).toBe(true);
  });

  it("falls back to UTC for a zone nobody knows", () => {
    expect(isNight(new Date("2026-12-24T12:00:00Z"), "Mars/Base")).toBe(false);
    expect(isNight(new Date("2026-12-24T12:00:00Z"), undefined)).toBe(false);
  });
});
