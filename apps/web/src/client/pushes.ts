import { decideAutoSwitch } from "../lib/push";
import type { Api } from "./api";
import type { Device, PushChannel } from "./device-ports";
import type { DeviceStorage } from "./ports";
import { remindersOf, type SettingsScreen } from "./settings";
import { createStore, type Store } from "./store";

const DISMISS_KEY = "polyglot.push.offerDismissed";
const SWITCHED_KEY = "polyglot.push.switchNoticeShown";

export interface PushesState {
  /** The learner is asked whether this app may bring the reminders. */
  offered: boolean;
  /** It has just begun to, and says so. */
  switched: boolean;
}

/** Reminders on this device in place of Telegram. */
export interface Pushes extends Store<PushesState> {
  /** Only an app opened from the home screen can receive pushes on iOS, so a browser tab never offers it. */
  possible: () => boolean;
  /** Possible, but the learner said no to this app. */
  denied: () => boolean;
  /** From a tap. False: the learner declined. */
  turnOn: (publicKey: string, auto?: boolean) => Promise<boolean>;
  /** An installed app takes over reminders the learner already gets in Telegram. */
  autoSwitch: () => Promise<void>;
  accept: () => Promise<void>;
  decline: () => void;
  /** Not to be offered again on this device. */
  dismiss: () => void;
  noticeRead: () => void;
}

export function createPushes(ports: {
  api: Pick<Api, "pushSubscribe">;
  settings: Pick<SettingsScreen, "apply" | "get">;
  storage: DeviceStorage;
  device: Pick<Device, "installed">;
  pushChannel: Pick<PushChannel, "open" | "permission" | "supported">;
}): Pushes {
  const { api, settings, storage, device, pushChannel } = ports;
  const { get, set, subscribe } = createStore<PushesState>({ offered: false, switched: false });
  const marked = (key: string) => storage.get(key) === "1";
  const possible = () => device.installed() && pushChannel.supported();
  // Not kept: at worst the learner sees the offer once more.
  const dismiss = () => void storage.set(DISMISS_KEY, "1");

  async function turnOn(publicKey: string, auto = false): Promise<boolean> {
    const address = await pushChannel.open(publicKey);
    if (!address) return false;
    await settings.apply(await api.pushSubscribe({ ...address, auto }));
    return true;
  }

  async function takeOver(): Promise<void> {
    const key = settings.get().settings?.notifications.pushPublicKey;
    if (!key) return;
    // One automatic switch per device: a later return to Telegram must stick.
    dismiss();
    const on = await turnOn(key, true).catch(() => false);
    if (!on || settings.get().settings?.notifications.channel !== "web" || marked(SWITCHED_KEY)) return;
    storage.set(SWITCHED_KEY, "1");
    set({ switched: true });
  }

  return {
    get,
    subscribe,
    possible,
    dismiss,
    turnOn,
    denied: () => possible() && pushChannel.permission() === "denied",
    async autoSwitch() {
      const reminders = remindersOf(settings.get());
      if (!reminders) return;
      const action = decideAutoSwitch({
        standalone: device.installed(),
        supported: pushChannel.supported(),
        pushAvailable: reminders.pushPublicKey !== null,
        notificationsEnabled: reminders.enabled,
        channel: reminders.channel,
        permission: pushChannel.permission(),
        dismissed: marked(DISMISS_KEY),
      });
      if (action === "subscribe") await takeOver();
      else if (action === "offer") set({ offered: true });
    },
    accept() {
      set({ offered: false });
      return takeOver();
    },
    decline() {
      set({ offered: false });
      dismiss();
    },
    noticeRead: () => set({ switched: false }),
  };
}
