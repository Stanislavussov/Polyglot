import { describe, expect, it } from "vitest";
import { coverFor, placesFor } from "./team-cover";

const at = (day: number, hour = 12) => new Date(2026, 11, day, hour);
const placesOver = (teamDays: number, days: number) =>
  Array.from({ length: days }, (_, i) => coverFor(teamDays, 7, at(1 + i)).place);

describe("team cover", () => {
  it("starts as one quiet place that stays, and leaves it behind at the first step", () => {
    expect(new Set(placesOver(0, 10))).toEqual(new Set(["hills"]));
    expect(coverFor(0, 7, at(1)).passerBy).toBeNull();
    expect(placesFor(5)).not.toContain("hills");
  });

  it("opens more places with every step and keeps the earlier ones", () => {
    expect(placesFor(5)).toHaveLength(4);
    expect(placesFor(14)).toEqual(expect.arrayContaining([...placesFor(5)]));
    expect(placesFor(30)).toHaveLength(12);
  });

  it("shows another place every day, and all of them before one comes back", () => {
    for (const teamDays of [5, 14, 30]) {
      const places = placesFor(teamDays);
      expect(new Set(placesOver(teamDays, places.length))).toEqual(new Set(places));
    }
  });

  it("keeps the place for the whole day and changes the light", () => {
    const covers = [3, 7, 12, 20, 23].map((hour) => coverFor(5, 7, at(1, hour)));
    expect(new Set(covers.map((cover) => cover.place)).size).toBe(1);
    expect(covers.map((cover) => cover.light)).toEqual(["night", "dawn", "day", "dusk", "night"]);
  });

  it("is always night in space", () => {
    const lights = Array.from({ length: 12 }, (_, i) => coverFor(30, 7, at(1 + i))).filter((c) => c.place === "moon");
    expect(lights.map((cover) => cover.light)).toEqual(["night"]);
  });
});
