/**
 * Spec — a daily limit covers the learner's calendar day and comes back whole at their midnight.
 * Moving to another timezone gives nothing back early: the day that was running is counted to its end.
 */
import { describe, expect, it } from "vitest";
import { learnerDay, moveToTimezone } from "./learner-day.js";

const day = (timezone: string | null, at: string) => {
  const { start, end } = learnerDay(timezone === null ? null : { timezone }, new Date(at));
  return [start.toISOString(), end.toISOString()];
};

describe("learnerDay", () => {
  it("runs from midnight to midnight in the learner's timezone", () => {
    expect(day("Europe/Moscow", "2026-12-25T20:00:00Z")).toEqual([
      "2026-12-24T21:00:00.000Z",
      "2026-12-25T21:00:00.000Z",
    ]);
    expect(day("Europe/Moscow", "2026-12-25T21:00:00Z")[0]).toBe("2026-12-25T21:00:00.000Z");
  });

  it("names the same end all day long, instead of moving it with every try", () => {
    expect(day("America/New_York", "2026-12-25T06:00:00Z")[1]).toBe(day("America/New_York", "2026-12-26T04:59:00Z")[1]);
  });

  it("falls back to UTC for a learner without settings", () => {
    expect(day(null, "2026-12-25T20:00:00Z")).toEqual(["2026-12-25T00:00:00.000Z", "2026-12-26T00:00:00.000Z"]);
  });
});

describe("moveToTimezone", () => {
  const at = (time: string) => new Date(`2026-12-25T${time}Z`);

  it("keeps counting the day that was running, however often the timezone changes", () => {
    let settings = moveToTimezone({ timezone: "UTC" }, "Pacific/Kiritimati", at("10:30:00"));
    expect(learnerDay(settings, at("10:31:00")).start).toEqual(at("00:00:00"));
    settings = moveToTimezone(settings, "Pacific/Auckland", at("11:30:00"));
    expect(learnerDay(settings, at("23:59:00")).start).toEqual(at("00:00:00"));
  });

  it("then follows the new timezone's own midnight", () => {
    const settings = moveToTimezone({ timezone: "UTC" }, "Europe/Moscow", at("10:30:00"));
    expect(learnerDay(settings, new Date("2026-12-26T00:00:00Z"))).toEqual({
      start: at("21:00:00"),
      end: new Date("2026-12-26T21:00:00Z"),
    });
  });

  it("holds nothing for a new learner or an unchanged timezone", () => {
    expect(moveToTimezone(null, "Asia/Tokyo")).toEqual({ timezone: "Asia/Tokyo" });
    expect(moveToTimezone({ timezone: "Asia/Tokyo" }, "Asia/Tokyo")).toEqual({ timezone: "Asia/Tokyo" });
  });
});
