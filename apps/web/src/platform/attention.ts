import type { Attention } from "../client/voice-ports";

const allowed = () => typeof Notification !== "undefined" && Notification.permission === "granted";

let ownTitle: string | null = null;

export const attention: Attention = {
  ask() {
    if (typeof Notification === "undefined" || Notification.permission !== "default") return;
    void Notification.requestPermission().catch(() => undefined);
  },
  title(text) {
    if (text !== null) {
      ownTitle ??= document.title;
      document.title = text;
    } else if (ownTitle !== null) {
      document.title = ownTitle;
      ownTitle = null;
    }
  },
  notify(title, body) {
    if (!allowed()) return false;
    try {
      new Notification(title, { body, tag: "lesson-warning" });
    } catch {
      // Some browsers allow notifications only from the service worker: the tab's title still says it.
    }
    return true;
  },
};
