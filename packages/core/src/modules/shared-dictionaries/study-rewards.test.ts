/**
 * Spec — achievements for days of study:
 * 1. A day's reward comes the next morning at eight on the learner's clock, not on the day itself.
 * 2. Days count in all, not in a row, and stay counted after the journal has dropped them.
 * 3. A second visit the same day hands out nothing more.
 */
import { describe, expect, it } from "vitest";
import type { RewardId } from "./reward-list.js";
import { grantStudyRewards } from "./study-rewards.js";

function setUp(studied: string[], kept: string[] = []) {
  const days = new Set(kept);
  const earned = new Set<RewardId>();
  const visit = (at: string, timezone = "UTC") =>
    grantStudyRewards(
      {
        progressRepository: {
          listActivityEvents: async (_userId, from, to) =>
            studied
              .map((time) => ({ kind: "review", occurredAt: new Date(time) }))
              .filter(({ occurredAt }) => occurredAt >= from && occurredAt < to),
        },
        studyDayRepository: {
          summary: async () => ({ count: days.size, last: [...days].sort().at(-1) ?? null }),
          add: async (_userId, added) => {
            for (const day of added) days.add(day);
          },
        },
        rewardRepository: {
          grant: async (_userId, rewards) => {
            const fresh = rewards.filter((reward) => !earned.has(reward));
            for (const reward of fresh) earned.add(reward);
            return fresh;
          },
        },
      },
      1,
      timezone,
      new Date(at),
    );
  return { visit, days };
}

const THREE_DAYS = ["2026-12-01T18:00:00Z", "2026-12-05T18:00:00Z", "2026-12-09T18:00:00Z"];

describe("achievements for days of study", () => {
  it("come the next morning, for days that need not be in a row", async () => {
    const { visit } = setUp(THREE_DAYS);
    expect(await visit("2026-12-09T20:00:00Z")).toEqual([]);
    expect(await visit("2026-12-10T07:59:00Z")).toEqual([]);
    expect(await visit("2026-12-10T08:00:00Z")).toEqual(["study_torch"]);
    expect(await visit("2026-12-10T09:00:00Z")).toEqual([]);
  });

  it("follow the learner's clock", async () => {
    const { visit } = setUp(THREE_DAYS);
    expect(await visit("2026-12-10T07:30:00Z", "Europe/London")).toEqual([]);
    expect(await visit("2026-12-10T07:30:00Z", "Europe/Prague")).toEqual(["study_torch"]);
  });

  it("keep days the journal no longer has", async () => {
    const { visit, days } = setUp(
      ["2026-12-09T18:00:00Z"],
      ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04", "2026-01-05", "2026-01-06"],
    );
    expect(await visit("2026-12-10T08:00:00Z")).toEqual(["study_torch", "study_compass"]);
    expect(days.size).toBe(7);
  });
});
