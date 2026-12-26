/**
 * Spec — reminders are saved without a wait:
 * 1. A change shows at once; the requests go one after another, and an early answer undoes no later change.
 * 2. A refused change is taken back alone, and the caller hears of it.
 * 3. Reminders are there only for whoever is offered them.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NotificationPatch, NotificationSettings, Settings } from "../lib/types";

const server = vi.hoisted(() => ({ updateNotifications: vi.fn() }));
vi.mock("../platform/api", () => ({ api: server }));

const stored = {
  offered: true,
  enabled: true,
  times: ["09:00"],
  batchSize: 5,
  timezone: "UTC",
} as NotificationSettings;
const answer = (notifications: Partial<NotificationSettings> = {}) =>
  ({ interfaceLang: "en", notifications: { ...stored, ...notifications } }) as Settings;

async function visit() {
  vi.resetModules();
  const store = await import("./settings");
  await store.applySettings(answer());
  return store;
}

beforeEach(() => {
  server.updateNotifications.mockReset();
  // Vue asks for one element as it loads.
  vi.stubGlobal("document", { documentElement: {}, createElement: () => ({}) });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
});

describe("saving the reminders", () => {
  it("shows every change at once and sends them in order", async () => {
    const answers: ((settings: Settings) => void)[] = [];
    server.updateNotifications.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    const { reminders, saveNotifications } = await visit();

    const first = saveNotifications({ batchSize: 10 });
    const second = saveNotifications({ timezone: "Europe/Prague" });
    expect(reminders.value).toMatchObject({ batchSize: 10, timezone: "Europe/Prague" });

    await vi.waitFor(() => expect(answers).toHaveLength(1));
    answers[0]?.(answer({ batchSize: 10 }));
    await first;
    expect(reminders.value).toMatchObject({ batchSize: 10, timezone: "Europe/Prague" });

    await vi.waitFor(() => expect(answers).toHaveLength(2));
    answers[1]?.(answer({ batchSize: 10, timezone: "Europe/Prague" }));
    await second;
    expect(server.updateNotifications.mock.calls.map(([patch]) => patch)).toEqual([
      { batchSize: 10 },
      { timezone: "Europe/Prague" },
    ]);
  });

  it("takes back only the change that was refused", async () => {
    server.updateNotifications.mockImplementation(async (patch: NotificationPatch) => {
      if (patch.batchSize) throw new Error("offline");
      return answer(patch);
    });
    const { reminders, saveNotifications } = await visit();

    const refused = saveNotifications({ batchSize: 10 });
    const kept = saveNotifications({ timezone: "Europe/Prague" });
    await expect(refused).rejects.toThrow("offline");
    await kept;
    expect(reminders.value).toMatchObject({ batchSize: 5, timezone: "Europe/Prague" });
  });

  it("has no reminders for a learner who is not offered them", async () => {
    const { applySettings, reminders } = await visit();
    expect(reminders.value).not.toBeNull();
    await applySettings(answer({ offered: false }));
    expect(reminders.value).toBeNull();
  });
});
