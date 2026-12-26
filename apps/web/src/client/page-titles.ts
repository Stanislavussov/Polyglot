import type { DeviceStorage } from "./ports";

const KEY = "pageTitle:";

/** The loading page shows the real title from the last visit (in the learner's language), so nothing shifts on load. */
export interface PageTitles {
  of: (path: string) => string;
  remember: (path: string, title: string) => void;
}

export const createPageTitles = ({ storage }: { storage: DeviceStorage }): PageTitles => ({
  of: (path) => storage.get(KEY + path) ?? "",
  remember: (path, title) => void storage.set(KEY + path, title),
});
