import { computed } from "vue";
import { remindersOf } from "../client/settings";
import type { Settings } from "../lib/types";
import { client } from "./client";

const store = client.settings;
export const settings = computed<Settings | null>({ get: () => store.get().settings, set: store.change });
export const reminders = computed(() => remindersOf(store.get()));
export const applySettings = store.apply;
export const restoreSettings = store.restore;
export const loadSettings = store.load;
export const saveSettings = store.save;
export const saveNotifications = store.saveNotifications;
export const languageName = store.languageName;
export const languageFlag = store.languageFlag;
export const isOwnLanguage = store.isOwnLanguage;
