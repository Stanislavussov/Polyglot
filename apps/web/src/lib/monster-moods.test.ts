import { describe, expect, it } from "vitest";
import { pickMood, TRAVEL_MOODS } from "./monster-moods";

describe("pickMood", () => {
  it("gives every travelling mood an even share of waits", () => {
    expect([0, 0.25, 0.5, 0.75].map(pickMood)).toEqual(["run", "search", "bike", "skate"]);
  });

  it("stays on a mood at the very edge of the roll", () => {
    expect(TRAVEL_MOODS).toContain(pickMood(0.9999999));
  });
});
