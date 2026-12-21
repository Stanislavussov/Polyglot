/**
 * A time changed on the website reaches the bot's in-memory schedule: real web API, real HTTP to
 * the bot's signal server, real Postgres. Without the signal the bot would keep its old copy and
 * the learner's next notification would silently never come.
 */
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { notificationRepository } from "@polyglot/adapter-db";
import { afterEach, describe, expect, it, vi } from "vitest";
import { closeMetricsServer, startMetricsServer } from "../../../../bot/src/metrics.js";
import { notificationSchedule as schedule } from "../../../../bot/src/notifications/notification-schedule.js";
import { uniqueTelegramId } from "../../../../bot/src/test-helpers/integration/id-factory.js";
import { arrangeWebLearner, createWebHarness } from "../../test-helpers/integration/web-harness.js";

/** A slot no other file configures: `isAnyoneDue` looks at every subscriber in the shared database. */
const SLOT = { time: "03:30", hour: 3, minute: 30 };

let server: Server | null = null;

afterEach(async () => {
  await closeMetricsServer(server);
  server = null;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("notification schedule signal", () => {
  it("moves the bot to the new time, and off it again when notifications are switched off", async () => {
    // Arrange — a bot that already holds a copy without this learner's new time
    const load = vi.spyOn(notificationRepository, "getScheduleOwners");
    schedule.invalidate();
    const invalidated = vi.fn(() => schedule.invalidate());
    server = startMetricsServer({ port: 0, signals: { "notification-schedule": invalidated } });
    await vi.waitFor(() => expect(server?.listening).toBe(true));
    vi.stubEnv("BOT_INTERNAL_URL", `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const web = await createWebHarness();
    expect(await schedule.isAnyoneDue(SLOT.hour, SLOT.minute)).toBe(false);
    expect(await schedule.isAnyoneDue(SLOT.hour, SLOT.minute)).toBe(false);
    expect(load).toHaveBeenCalledTimes(1);

    // Act — the learner picks the time on the website
    const saved = await web.as(userId).patch("/api/settings/notifications", { enabled: true, times: [SLOT.time] });

    // Assert
    expect(saved.status).toBe(200);
    await vi.waitFor(() => expect(invalidated).toHaveBeenCalled());
    expect(await schedule.isAnyoneDue(SLOT.hour, SLOT.minute)).toBe(true);

    // Act — and switches notifications off
    invalidated.mockClear();
    await web.as(userId).patch("/api/settings/notifications", { enabled: false });

    // Assert
    await vi.waitFor(() => expect(invalidated).toHaveBeenCalled());
    expect(await schedule.isAnyoneDue(SLOT.hour, SLOT.minute)).toBe(false);
  });
});
