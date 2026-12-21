import type { NotificationScheduleOwner } from "@polyglot/core";
import { describe, expect, it, vi } from "vitest";
import { createNotificationSchedule } from "./notification-schedule.js";

const at = (...times: string[]): NotificationScheduleOwner => ({ timezone: "UTC", notificationTimes: times });

const isDue = (owner: NotificationScheduleOwner, hour: number, minute: number) =>
  owner.notificationTimes.includes(`${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`);

describe("createNotificationSchedule", () => {
  it("reads the database once and answers every later tick from memory", async () => {
    const load = vi.fn().mockResolvedValue([at("08:00", "18:30")]);
    const schedule = createNotificationSchedule({ load, isDue });

    const due: string[] = [];
    for (let slot = 0; slot < 48; slot++) {
      const hour = Math.floor(slot / 2);
      const minute = (slot % 2) * 30;
      if (await schedule.isAnyoneDue(hour, minute)) due.push(`${hour}:${minute}`);
    }

    expect(due).toEqual(["8:0", "18:30"]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("follows a changed time after invalidation", async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce([at("08:00")])
      .mockResolvedValueOnce([at("09:00")]);
    const schedule = createNotificationSchedule({ load, isDue });
    expect(await schedule.isAnyoneDue(9, 0)).toBe(false);

    schedule.invalidate();

    expect(await schedule.isAnyoneDue(9, 0)).toBe(true);
    expect(await schedule.isAnyoneDue(8, 0)).toBe(false);
  });

  it("does not keep a copy that changed while it was being read", async () => {
    let finishRead: (owners: NotificationScheduleOwner[]) => void = () => {};
    const load = vi
      .fn()
      .mockReturnValueOnce(
        new Promise<NotificationScheduleOwner[]>((resolve) => {
          finishRead = resolve;
        }),
      )
      .mockResolvedValueOnce([at("09:00")]);
    const schedule = createNotificationSchedule({ load, isDue });

    const reading = schedule.isAnyoneDue(9, 0);
    schedule.invalidate();
    finishRead([at("08:00")]);
    await reading;

    expect(await schedule.isAnyoneDue(9, 0)).toBe(true);
  });

  it("lets the tick run when the schedule cannot be read, and tries again next time", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("db down")).mockResolvedValueOnce([]);
    const schedule = createNotificationSchedule({ load, isDue });

    expect(await schedule.isAnyoneDue(9, 0)).toBe(true);
    expect(await schedule.isAnyoneDue(9, 0)).toBe(false);
  });
});
