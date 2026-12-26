/**
 * @business An installed app takes over the reminders a learner gets in Telegram, once a device: whoever goes back to
 * Telegram later stays there, and hears of the switch only one time.
 */
import { beforeEach, expect, it, vi } from "vitest";
import type { Settings } from "../lib/types";
import { createPushes, type Pushes } from "./pushes";

let kept: Map<string, string>;
let channel: "bot" | "web";
let permission: "granted" | "default" | "denied";
const open = vi.fn();

const settings = () => ({ notifications: { enabled: true, channel, pushPublicKey: "key" } }) as unknown as Settings;

function app(): Pushes {
  return createPushes({
    api: { pushSubscribe: async () => settings() },
    settings: {
      get: () => ({ settings: settings() }) as never,
      apply: async () => {
        channel = "web";
      },
    },
    storage: {
      get: (key) => kept.get(key) ?? null,
      set: (key, value) => (value === null ? kept.delete(key) : Boolean(kept.set(key, value))),
    },
    device: { installed: () => true },
    pushChannel: { supported: () => true, permission: () => permission, open },
  });
}

beforeEach(() => {
  kept = new Map();
  channel = "bot";
  permission = "granted";
  open.mockReset().mockResolvedValue({ endpoint: "https://push/1", keys: { p256dh: "a", auth: "b" } });
});

it("takes the reminders over by itself where it already may, and says so", async () => {
  const pushes = app();
  await pushes.autoSwitch();

  expect(channel).toBe("web");
  expect(pushes.get().switched).toBe(true);
  pushes.noticeRead();
  expect(pushes.get().switched).toBe(false);
});

it("leaves whoever went back to Telegram there", async () => {
  await app().autoSwitch();
  channel = "bot";

  await app().autoSwitch();

  expect(open).toHaveBeenCalledTimes(1);
  expect(channel).toBe("bot");
});

it("asks first where it may not yet, and tells of the switch once", async () => {
  permission = "default";
  const pushes = app();
  await pushes.autoSwitch();
  expect(open).not.toHaveBeenCalled();
  expect(pushes.get().offered).toBe(true);

  await pushes.accept();
  expect(pushes.get()).toEqual({ offered: false, switched: true });

  pushes.noticeRead();
  await pushes.accept();
  expect(pushes.get().switched).toBe(false);
});

it("does not offer again after a no", async () => {
  permission = "default";
  const pushes = app();
  await pushes.autoSwitch();
  pushes.decline();

  const next = app();
  await next.autoSwitch();
  expect(next.get().offered).toBe(false);
});
