import { describe, expect, it, vi } from "vitest";
import type { NotificationRepository } from "../../ports/notification.repository.js";
import type { UserRepository } from "../../ports/user.repository.js";
import { withScheduleSignal } from "./notification-schedule-signal.js";

describe("withScheduleSignal", () => {
  function setUp() {
    const order: string[] = [];
    const write = (name: string) =>
      vi.fn(async () => {
        order.push(name);
      });
    const onChange = vi.fn(() => {
      order.push("signal");
    });
    const wrapped = withScheduleSignal(
      {
        userRepository: { updateSettings: write("save") } as unknown as Pick<UserRepository, "updateSettings">,
        notificationRepository: {
          updatePrefs: write("save"),
          disableNotifications: write("save"),
        } as Pick<NotificationRepository, "updatePrefs" | "disableNotifications">,
      },
      onChange,
    );
    return { ...wrapped, onChange, order };
  }

  it.each([
    ["times", { notificationTimes: ["09:00"] }],
    ["the switch", { notificationEnabled: false }],
  ])("signals after %s changed, once the write is done", async (_name, prefs) => {
    const { notificationRepository, order } = setUp();
    await notificationRepository.updatePrefs(1, prefs);
    expect(order).toEqual(["save", "signal"]);
  });

  it("signals when a timezone may have changed or a user is unsubscribed", async () => {
    const { userRepository, notificationRepository, onChange } = setUp();
    await userRepository.updateSettings(1, { interfaceLang: "en", nativeLang: "ru", learningLangs: ["de"] });
    await notificationRepository.disableNotifications(1);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("stays quiet when only the content of the notification changed", async () => {
    const { notificationRepository, onChange } = setUp();
    await notificationRepository.updatePrefs(1, { notificationType: "srs", notificationBatchSize: 5 });
    expect(onChange).not.toHaveBeenCalled();
  });
});
