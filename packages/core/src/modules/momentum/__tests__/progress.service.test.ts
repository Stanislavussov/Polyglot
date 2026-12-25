import { describe, expect, it, vi } from "vitest";
import type { ProgressRepository } from "../../../ports/progress.repository.js";
import { DEFAULT_MOTIVATION_CONFIG, type MotivationConfig } from "../momentum.types.js";
import { createProgressService } from "../progress.service.js";

const NOW = new Date("2026-11-08T12:00:00.000Z");

function fakeRepo(overrides: Partial<ProgressRepository> = {}): ProgressRepository {
  return {
    listActivityEvents: vi.fn(async () => []),
    claimMilestones: vi.fn(async (_userId, milestones) => [...milestones]),
    ...overrides,
  };
}

function serviceWith(repo: ProgressRepository, flags: Partial<MotivationConfig> = { progressGoalsEnabled: true }) {
  return createProgressService({
    progressRepository: repo,
    getMotivationConfig: async () => ({ ...DEFAULT_MOTIVATION_CONFIG, ...flags }),
    getTimezone: async () => "UTC",
    countMatureWords: async () => 44,
    now: () => NOW,
  });
}

const reviewsToday = Array.from({ length: 5 }, (_, index) => ({
  kind: "review",
  occurredAt: new Date(NOW.getTime() - index * 60_000),
}));

describe("progressService.getProgressView", () => {
  it("is null and touches nothing while the ladder is hidden", async () => {
    const repo = fakeRepo();

    expect(await serviceWith(repo, {}).getProgressView(1)).toBeNull();
    expect(repo.listActivityEvents).not.toHaveBeenCalled();
    expect(repo.claimMilestones).not.toHaveBeenCalled();
  });

  it("builds the day, week and milestone from the live journal", async () => {
    const repo = fakeRepo({
      listActivityEvents: vi.fn(async () => [
        ...reviewsToday,
        { kind: "save", occurredAt: new Date("2026-11-07T10:00:00.000Z") },
        { kind: "translate", occurredAt: new Date("2026-11-06T10:00:00.000Z") },
      ]),
    });

    const view = await serviceWith(repo).getProgressView(1);

    expect(view).toEqual({
      milestone: { target: 50, remaining: 6 },
      day: { done: true, reviews: 5, target: 5 },
      week: { met: false, days: 2, target: 4 },
      goal: "week",
    });
    // Seven local days, today included.
    expect(repo.listActivityEvents).toHaveBeenCalledWith(
      1,
      new Date("2026-11-02T00:00:00.000Z"),
      new Date("2026-11-09T00:00:00.000Z"),
    );
    expect(repo.claimMilestones).toHaveBeenCalledWith(1, [10], NOW);
  });

  it("asks for nothing more once today and this week are done", async () => {
    const repo = fakeRepo({
      listActivityEvents: vi.fn(async () => [
        ...reviewsToday,
        ...["05", "06", "07"].map((day) => ({ kind: "save", occurredAt: new Date(`2026-11-${day}T10:00:00.000Z`) })),
      ]),
    });

    expect((await serviceWith(repo).getProgressView(1))?.goal).toBeNull();
  });
});
