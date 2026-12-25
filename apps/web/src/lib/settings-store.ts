import { computed, shallowRef } from "vue";
import { api } from "./api";
import { lang, setLang } from "./i18n";
import type { NotificationPatch, NotificationSettings, Settings, SettingsPatch } from "./types";
import { unlistedLanguageName } from "./unlisted-language";

export const settings = shallowRef<Settings | null>(null);

/** The reminders, for whoever can get them. A copy cached before `offered` existed says nothing: shown, as it was then. */
export const reminders = computed(() => {
  const current = settings.value?.notifications;
  return current && current.offered !== false ? current : null;
});

/** What the server said last, and the changes shown over it that it has not answered yet, oldest first. */
let storedReminders: NotificationSettings | null = null;
let unanswered: NotificationPatch[] = [];

function show(stored: Settings): void {
  storedReminders = stored.notifications;
  settings.value = { ...stored, notifications: Object.assign({}, stored.notifications, ...unanswered) };
}

// The last settings, so a repeat visit renders the real page at once instead of a loader
// that is swapped out (and blinks) when the server answers; the server's copy still wins.
const CACHE_KEY = "settings";

/** Every fresh copy from the server goes through here, so the cache a repeat visit starts from is never stale. */
export async function applySettings(next: Settings): Promise<void> {
  show(next);
  await setLang(next.interfaceLang || "en");
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(next));
  } catch {
    // Storage off: every visit waits for the server, as before.
  }
}

/** True when cached settings were applied and the page can render before the server answers. */
export async function restoreSettings(): Promise<boolean> {
  try {
    const cached: unknown = JSON.parse(localStorage.getItem(CACHE_KEY) ?? "null");
    if (typeof cached !== "object" || cached === null || !("interfaceLang" in cached)) return false;
    show(cached as Settings);
    await setLang((cached as Settings).interfaceLang || "en");
    return true;
  } catch {
    return false;
  }
}

export async function loadSettings(): Promise<void> {
  await applySettings(await api.settings());
}

export async function saveSettings(patch: SettingsPatch): Promise<void> {
  await applySettings(await api.updateSettings(patch));
}

let lastSave: Promise<unknown> = Promise.resolve();

/** Shown as done at once and sent one after another; rejects, with the change taken back, when the server refuses it. */
export function saveNotifications(patch: NotificationPatch): Promise<void> {
  const answered = () => {
    unanswered = unanswered.filter((waiting) => waiting !== patch);
  };
  unanswered = [...unanswered, patch];
  redraw();
  const save = lastSave.then(async () => {
    try {
      const answer = await api.updateNotifications(patch);
      answered();
      await applySettings(answer);
    } catch (error) {
      answered();
      redraw();
      throw error;
    }
  });
  lastSave = save.catch(() => undefined);
  return save;
}

function redraw(): void {
  if (settings.value && storedReminders) show({ ...settings.value, notifications: storedReminders });
}

export function languageName(code: string): string {
  return (
    settings.value?.languages.find((language) => language.code === code)?.name ?? unlistedLanguageName(code, lang.value)
  );
}

export function languageFlag(code: string): string {
  return settings.value?.languages.find((language) => language.code === code)?.flag ?? "";
}

// English is always on offer as a source, as core's answer check allows it.
export function isOwnLanguage(code: string): boolean {
  const current = settings.value;
  return !current || code === "en" || code === current.nativeLang || current.learningLangs.includes(code);
}
