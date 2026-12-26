import type { NotificationPatch, NotificationSettings, Settings, SettingsPatch } from "../lib/types";
import type { Api } from "./api";
import type { Language } from "./language";
import type { DeviceStorage } from "./ports";
import { createStore, type Store } from "./store";
import { unlistedLanguageName } from "./unlisted-language";

export interface SettingsState {
  settings: Settings | null;
}

export interface SettingsScreen extends Store<SettingsState> {
  /** Every fresh copy from the server goes through here, so the cache a repeat visit starts from is never stale. */
  apply: (next: Settings) => Promise<void>;
  /** True when cached settings were applied and the page can render before the server answers. */
  restore: () => Promise<boolean>;
  /** What this page already knows better than the last answer; nothing is kept for the next visit. */
  change: (settings: Settings | null) => void;
  load: () => Promise<void>;
  save: (patch: SettingsPatch) => Promise<void>;
  /** Shown as done at once and sent one after another; rejects, with the change taken back, when the server refuses it. */
  saveNotifications: (patch: NotificationPatch) => Promise<void>;
  languageName: (code: string) => string;
  languageFlag: (code: string) => string;
  isOwnLanguage: (code: string) => boolean;
}

// The last settings, so a repeat visit renders the real page at once instead of a loader
// that is swapped out (and blinks) when the server answers; the server's copy still wins.
const CACHE_KEY = "settings";

/** The reminders, for whoever can get them. A copy cached before `offered` existed says nothing: shown, as it was then. */
export function remindersOf({ settings }: SettingsState): NotificationSettings | null {
  const current = settings?.notifications;
  return current && current.offered !== false ? current : null;
}

export function createSettings(ports: {
  api: Pick<Api, "settings" | "updateSettings" | "updateNotifications">;
  storage: DeviceStorage;
  language: Pick<Language, "choose" | "code">;
}): SettingsScreen {
  const { api, storage, language } = ports;
  const { get, set, subscribe } = createStore<SettingsState>({ settings: null });
  /** What the server said last, and the changes shown over it that it has not answered yet, oldest first. */
  let storedReminders: NotificationSettings | null = null;
  let unanswered: NotificationPatch[] = [];
  let lastSave: Promise<unknown> = Promise.resolve();

  function show(stored: Settings): void {
    storedReminders = stored.notifications;
    set({ settings: { ...stored, notifications: Object.assign({}, stored.notifications, ...unanswered) } });
  }

  function redraw(): void {
    const { settings } = get();
    if (settings && storedReminders) show({ ...settings, notifications: storedReminders });
  }

  async function apply(next: Settings): Promise<void> {
    show(next);
    await language.choose(next.interfaceLang || "en");
    storage.set(CACHE_KEY, JSON.stringify(next));
  }

  const listed = (code: string) => get().settings?.languages.find((one) => one.code === code);

  return {
    get,
    subscribe,
    apply,
    async restore() {
      try {
        const cached: unknown = JSON.parse(storage.get(CACHE_KEY) ?? "null");
        if (typeof cached !== "object" || cached === null || !("interfaceLang" in cached)) return false;
        show(cached as Settings);
        await language.choose((cached as Settings).interfaceLang || "en");
        return true;
      } catch {
        return false;
      }
    },
    change: (settings) => (settings ? show(settings) : set({ settings })),
    load: async () => apply(await api.settings()),
    save: async (patch) => apply(await api.updateSettings(patch)),
    saveNotifications(patch) {
      const answered = () => {
        unanswered = unanswered.filter((waiting) => waiting !== patch);
      };
      unanswered = [...unanswered, patch];
      redraw();
      const save = lastSave.then(async () => {
        try {
          const answer = await api.updateNotifications(patch);
          answered();
          await apply(answer);
        } catch (error) {
          answered();
          redraw();
          throw error;
        }
      });
      lastSave = save.catch(() => undefined);
      return save;
    },
    languageName: (code) => listed(code)?.name ?? unlistedLanguageName(code, language.code()),
    languageFlag: (code) => listed(code)?.flag ?? "",
    // English is always on offer as a source, as core's answer check allows it.
    isOwnLanguage(code) {
      const current = get().settings;
      return !current || code === "en" || code === current.nativeLang || current.learningLangs.includes(code);
    },
  };
}
