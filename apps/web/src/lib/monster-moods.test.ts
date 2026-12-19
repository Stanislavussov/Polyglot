import { describe, expect, it } from "vitest";
import { pickMood, TRAVEL_MOODS } from "./monster-moods";

describe("pickMood", () => {
  it("gives every travelling mood an even share of waits", () => {
    expect([0, 0.34, 0.67].map(pickMood)).toEqual(["run", "search", "bike"]);
  });

  it("stays on a mood at the very edge of the roll", () => {
    expect(TRAVEL_MOODS).toContain(pickMood(0.9999999));
  });
});
