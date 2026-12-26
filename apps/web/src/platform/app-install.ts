import type { Installer } from "../client/device-ports";
import { createStore } from "../client/store";

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface RelatedAppsNavigator {
  getInstalledRelatedApps?(): Promise<{ platform: string }[]>;
}

/**
 * Whether this site is already installed as an app on the device. Only Chromium answers, through the manifest's
 * `related_applications`; everywhere else, Safari included, the site cannot know and this says false.
 */
export async function installedHere(browser: RelatedAppsNavigator): Promise<boolean> {
  try {
    const apps = (await browser.getInstalledRelatedApps?.()) ?? [];
    return apps.some((app) => app.platform === "webapp");
  } catch {
    // Chromium rejects outside a top-level page.
    return false;
  }
}

const { get, set, subscribe } = createStore({ offered: false, installed: false });
let offer: InstallPromptEvent | null = null;

function keepOffer(event: InstallPromptEvent | null): void {
  offer = event;
  set({ offered: event !== null });
}

// At import, not when asked for: Chrome fires beforeinstallprompt once, early, while settings still load.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    keepOffer(event as InstallPromptEvent);
  });
  window.addEventListener("appinstalled", () => {
    keepOffer(null);
    set({ installed: true });
  });
  void installedHere(navigator as RelatedAppsNavigator).then((found) => {
    if (found) set({ installed: true });
  });
}

export const installer: Installer = {
  get,
  subscribe,
  async prompt() {
    const event = offer;
    if (!event) return false;
    // The browser allows one prompt per event.
    keepOffer(null);
    await event.prompt();
    return (await event.userChoice).outcome === "accepted";
  },
  onInstalled: (listener) => window.addEventListener("appinstalled", listener),
};
