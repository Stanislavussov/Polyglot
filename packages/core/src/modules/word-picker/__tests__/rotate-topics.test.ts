/**
 * Topic rotation — the order the word picker offers its topics in.
 *
 * Never-opened topics lead, topics opened long ago come back, the ones opened this week wait at the end. The order
 * holds for a day, so a reload moves nothing, and changes with the next.
 */
import { describe, expect, it } from "vitest";
import { rotateTopics } from "../rotate-topics.js";

const NOW = new Date("2026-12-25T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);
const topics = Array.from({ length: 14 }, (_, i) => ({ id: i + 1 }));
const ids = (list: { id: number }[]) => list.map((topic) => topic.id);

describe("rotateTopics", () => {
  it("keeps every topic exactly once", () => {
    const rotated = rotateTopics(topics, new Map([[3, daysAgo(1)]]), { userId: 1, now: NOW });
    expect(ids(rotated).sort((a, b) => a - b)).toEqual(ids(topics));
  });

  it("holds the order within a day and changes it the next day", () => {
    const today = ids(rotateTopics(topics, new Map(), { userId: 1, now: NOW }));
    expect(ids(rotateTopics(topics, new Map(), { userId: 1, now: new Date("2026-12-25T20:00:00Z") }))).toEqual(today);
    expect(ids(rotateTopics(topics, new Map(), { userId: 1, now: new Date("2026-12-26T12:00:00Z") }))).not.toEqual(
      today,
    );
  });

  it("gives two learners a different order on the same day", () => {
    const first = ids(rotateTopics(topics, new Map(), { userId: 1, now: NOW }));
    expect(ids(rotateTopics(topics, new Map(), { userId: 2, now: NOW }))).not.toEqual(first);
  });

  it("puts new topics first, then those opened over a week ago, then this week's, the latest last", () => {
    const opened = new Map([
      [1, daysAgo(0)],
      [2, daysAgo(3)],
      [3, daysAgo(30)],
    ]);
    const rotated = rotateTopics([{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }], opened, { userId: 1, now: NOW });
    expect(ids(rotated)).toEqual([4, 3, 2, 1]);
  });
});
