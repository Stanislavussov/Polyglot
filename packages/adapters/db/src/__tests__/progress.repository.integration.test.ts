/** Goal-ladder reads and milestone claims against real Postgres. Every test owns its user, so parallel workers never meet. */
import { describe, expect, it } from "vitest";
import { getDb } from "../connection.js";
import { progressRepository } from "../repositories/progress.repository.js";
import { userRepository } from "../repositories/user.repository.js";
import { momentumEvents } from "../schema.js";
import { uniqueTelegramId } from "../test-helpers/integration/id-factory.js";

const NOW = new Date("2026-11-08T12:00:00.000Z");

async function freshUser(): Promise<number> {
  return (await userRepository.create({ telegramId: uniqueTelegramId(), username: "progress-test" })).id;
}

describe("progressRepository.listActivityEvents", () => {
  it("returns learning events inside the half-open range only", async () => {
    const userId = await freshUser();
    const event = (kind: "review" | "translate", iso: string) => ({
      userId,
      kind,
      weight: 1,
      occurredAt: new Date(iso),
      dedupeKey: `seed:${kind}:${iso}`,
    });
    await getDb()
      .insert(momentumEvents)
      .values([
        event("review", "2026-11-01T23:59:59.000Z"),
        event("review", "2026-11-02T00:00:00.000Z"),
        event("translate", "2026-11-03T10:00:00.000Z"),
        event("review", "2026-11-09T00:00:00.000Z"),
      ]);

    const events = await progressRepository.listActivityEvents(
      userId,
      new Date("2026-11-02T00:00:00.000Z"),
      new Date("2026-11-09T00:00:00.000Z"),
    );

    expect(events).toEqual([{ kind: "review", occurredAt: new Date("2026-11-02T00:00:00.000Z") }]);
  });
});

describe("progressRepository.claimMilestones", () => {
  it("claims each milestone once and keeps it after the count drops", async () => {
    const userId = await freshUser();

    expect((await progressRepository.claimMilestones(userId, [10, 50], NOW)).sort((a, b) => a - b)).toEqual([10, 50]);
    expect((await progressRepository.claimMilestones(userId, [10], NOW)).sort((a, b) => a - b)).toEqual([10, 50]);
  });
});
