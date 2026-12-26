import { browserZone } from "../lib/browser-zone";
import type { NotificationChannel, NotificationPatch, NotificationSettings } from "../lib/types";
import type { Language } from "./language";
import type { Pushes } from "./pushes";
import { remindersOf, type SettingsScreen } from "./settings";
import { createStore, type OwnStore, type Store } from "./store";
import type { Toasts } from "./toasts";

// The bot's grid: every half hour of the day.
const SLOTS = Array.from({ length: 48 }, (_, slot) => {
  const minutes = slot * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
});

/** The topic of the reminders as typed, until the server has it: a failed save does not lose it with the form. */
export type TypedTopic = OwnStore<{ text: string | null }>;
export const createTypedTopic = (): TypedTopic => createStore<{ text: string | null }>({ text: null });

export interface RemindersFormState {
  /** This device is being asked for its notices. */
  subscribing: boolean;
  denied: boolean;
  saved: boolean;
  /** A text key. */
  failed: "web.common.error" | "web.notif.notSaved" | null;
}

/** When and what reminders come. */
export interface RemindersForm extends Store<RemindersFormState> {
  /** Whether they can come to this app instead of Telegram. */
  appCanNotify: boolean;
  /** The zone this device is set to, when it says. */
  deviceZone: string | null;
  /** Shown as saved at once; a refusal after the form has closed is told over the page. */
  save: (patch: NotificationPatch) => Promise<void>;
  chooseChannel: (channel: NotificationChannel) => Promise<void>;
  times: () => readonly string[];
  freeSlots: () => readonly string[];
  /** The last time cannot be removed: an empty schedule means "not configured", as in the bot. */
  canToggle: (slot: string) => boolean;
  toggleTime: (slot: string) => void;
  zones: () => readonly string[];
  topic: () => string;
  typeTopic: (text: string) => void;
  saveTopic: () => void;
  stop: () => void;
}

/** Contextual and expressions reminders bring AI content, never a deck, so the deck size does nothing for them. */
export const sendsDeck = ({ type }: NotificationSettings): boolean => type !== "contextual" && type !== "expressions";

const topicOf = (text: string | null): string | null => text?.trim() || null;

export function createRemindersForm(ports: {
  settings: Pick<SettingsScreen, "get" | "saveNotifications">;
  typedTopic: TypedTopic;
  pushes: Pick<Pushes, "denied" | "dismiss" | "possible" | "turnOn">;
  toasts: Pick<Toasts, "failure">;
  language: Pick<Language, "t">;
}): RemindersForm {
  const { settings, typedTopic, pushes, toasts, language } = ports;
  const { get, set, subscribe } = createStore<RemindersFormState>({
    subscribing: false,
    denied: pushes.denied(),
    saved: false,
    failed: null,
  });
  const now = () => remindersOf(settings.get());
  const deviceZone = browserZone();
  let closed = false;

  async function save(patch: NotificationPatch): Promise<void> {
    set({ saved: true, failed: null });
    try {
      await settings.saveNotifications(patch);
      if (patch.context !== undefined && topicOf(typedTopic.get().text) === patch.context)
        typedTopic.set({ text: null });
    } catch {
      set({ saved: false, failed: "web.notif.notSaved" });
      if (closed) toasts.failure(language.t("web.notif.notSaved"));
    }
  }

  function saveTopic(): void {
    const { text } = typedTopic.get();
    const reminders = now();
    if (text === null || !reminders) return;
    const context = topicOf(text);
    if (context !== reminders.context) void save({ context });
  }

  return {
    get,
    subscribe,
    appCanNotify: pushes.possible(),
    deviceZone,
    save,
    saveTopic,
    async chooseChannel(channel) {
      const reminders = now();
      if (channel === reminders?.channel) return;
      if (channel === "bot") {
        pushes.dismiss();
        return save({ channel });
      }
      const key = reminders?.pushPublicKey;
      if (!key) return;
      set({ subscribing: true, failed: null });
      try {
        const on = await pushes.turnOn(key);
        set({ denied: !on });
        if (!on) return;
      } catch {
        set({ failed: "web.common.error" });
        return;
      } finally {
        set({ subscribing: false });
      }
      await save({ channel });
    },
    times: () => [...(now()?.times ?? [])].sort(),
    freeSlots: () => SLOTS.filter((slot) => !now()?.times.includes(slot)),
    canToggle(slot) {
      const times = now()?.times ?? [];
      return times.includes(slot) ? times.length > 1 : times.length < (now()?.options.maxTimes ?? 0);
    },
    toggleTime(slot) {
      const times = now()?.times ?? [];
      void save({ times: times.includes(slot) ? times.filter((time) => time !== slot) : [...times, slot] });
    },
    zones() {
      const all = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
      return [...new Set([now()?.timezone ?? "UTC", ...(deviceZone ? [deviceZone] : []), "UTC", ...all])];
    },
    topic: () => typedTopic.get().text ?? now()?.context ?? "",
    typeTopic: (text) => typedTopic.set({ text }),
    // The form may be closed with the cursor still in the box.
    stop() {
      closed = true;
      saveTopic();
    },
  };
}
