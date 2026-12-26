import { describe, expect, it } from "vitest";
import { lightAt, seasonAt, skyAt } from "./sky";

const on = (month: number, day = 15, hour = 12) => new Date(2026, month - 1, day, hour);
const NORTH = "Europe/Prague";

describe("season", () => {
  it("follows the learner's calendar", () => {
    const year = Array.from({ length: 12 }, (_, i) => seasonAt(on(i + 1), NORTH));
    expect(year).toEqual([
      "winter",
      "winter",
      "spring",
      "spring",
      "spring",
      "summer",
      "summer",
      "summer",
      "autumn",
      "autumn",
      "autumn",
      "winter",
    ]);
  });

  it("is the opposite one south of the equator", () => {
    for (const zone of ["America/Sao_Paulo", "America/Argentina/Cordoba", "Australia/Sydney", "Africa/Johannesburg"])
      expect([zone, seasonAt(on(1), zone), seasonAt(on(7), zone)]).toEqual([zone, "summer", "winter"]);
  });
});

describe("light", () => {
  it("goes from night through dawn, day and dusk to night", () => {
    expect([3, 7, 12, 20, 23].map((hour) => lightAt(hour))).toEqual(["night", "dawn", "day", "dusk", "night"]);
  });

  it("makes the day of a winter short and that of a summer long", () => {
    expect([6, 8, 12, 17, 19].map((hour) => skyAt(on(12, 26, hour), NORTH).light)).toEqual([
      "night",
      "dawn",
      "day",
      "dusk",
      "night",
    ]);
    expect([6, 8, 12, 17, 19].map((hour) => skyAt(on(6, 26, hour), NORTH).light)).toEqual([
      "dawn",
      "day",
      "day",
      "day",
      "dusk",
    ]);
  });
});
