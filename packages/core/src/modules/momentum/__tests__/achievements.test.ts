/**
 * Spec — what a learner achieved lately:
 * 1. Today, the last 7 and the last 30 days, today included, by the learner's own calendar.
 * 2. Counted: words added, reviews, words that reached long-term memory. Other events are not achievements.
 * 3. A timezone the database cannot vouch for counts as UTC instead of failing.
 */
import { describe, expect, it } from "vitest";
import { countAchievements } from "../achievements.js";

const NOW = new Date("2026-12-25T10:00:00Z");
const LEARNER = 7;

function count(timezone: string, journal: [kind: string, at: string][], added: string[] = [], now = NOW) {
  return countAchievements(
    {
      userRepository: { getSettings: async () => ({ timezone }) },
      progressRepository: {
        listActivityEvents: async (_userId, from, to) =>
          journal
            .map(([kind, at]) => ({ kind, occurredAt: new Date(at) }))
            .filter(({ occurredAt }) => occurredAt >= from && occurredAt < to),
      },
      vocabularyRepository: {
        listAddedAt: async (_userId, since) => added.map((at) => new Date(at)).filter((at) => at >= since),
      },
    },
    LEARNER,
    now,
  );
}

describe("achievements by period", () => {
  it("puts each day into the periods that hold it", async () => {
    const days = ["2026-12-25", "2026-12-19", "2026-12-18", "2026-11-26", "2026-11-25"].map(
      (day) => `${day}T09:00:00Z`,
    );
    const reviews = days.map((at): [string, string] => ["review", at]);
    expect(await count("UTC", reviews, days)).toEqual({
      day: { added: 1, reviews: 1, matured: 0 },
      week: { added: 2, reviews: 2, matured: 0 },
      month: { added: 4, reviews: 4, matured: 0 },
    });
  });

  it("tells the kinds apart and leaves out what is not an achievement", async () => {
    const at = "2026-12-25T09:00:00Z";
    const { day } = await count("UTC", [
      ["review", at],
      ["review", at],
      ["mature", at],
      // The words come from the dictionary: a ready-made set is not in the journal.
      ["save", at],
      ["lesson", at],
    ]);
    expect(day).toEqual({ added: 0, reviews: 2, matured: 1 });
  });

  it("starts the day at the learner's midnight", async () => {
    const evening: [string, string][] = [["review", "2026-12-24T23:30:00Z"]];
    expect((await count("Europe/Prague", evening)).day.reviews).toBe(1);
    expect((await count("Europe/London", evening)).day.reviews).toBe(0);
  });

  it("keeps whole days across a clock change", async () => {
    // Prague went back an hour on 25 October: the week opens at 22:00 UTC, not 23:00.
    const opening: [string, string][] = [["review", "2026-10-20T22:30:00Z"]];
    const { week } = await count("Europe/Prague", opening, [], new Date("2026-10-27T10:00:00Z"));
    expect(week.reviews).toBe(1);
  });

  it("counts by UTC when the stored timezone is broken", async () => {
    expect((await count("Mars/Base", [["review", "2026-12-25T00:10:00Z"]])).day.reviews).toBe(1);
  });
});
