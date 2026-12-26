import type { Updates } from "../client/device-ports";
import { createStore } from "../client/store";
import { newBuildSaved } from "./new-build";

const { get, set, subscribe } = createStore({ ready: false });
let registration: ServiceWorkerRegistration | null = null;

async function offerNewBuild(): Promise<void> {
  // With no controller this is the first install, not an update: nothing old to replace.
  if (navigator.serviceWorker.controller && (await newBuildSaved())) set({ ready: true });
}

function watchInstalling(worker: ServiceWorker): void {
  worker.addEventListener("statechange", () => {
    if (worker.state === "installed") void offerNewBuild();
  });
}

export const updates: Updates = {
  get,
  subscribe,
  async watch() {
    if (!("serviceWorker" in navigator)) return;
    registration = await navigator.serviceWorker.register("/sw.js").catch(() => null);
    if (!registration) return;
    if (registration.waiting) void offerNewBuild();
    registration.addEventListener("updatefound", () => {
      if (registration?.installing) watchInstalling(registration.installing);
    });
    // An installed app can stay open for days; look for a new build whenever it comes back to the front.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") void registration?.update().catch(() => undefined);
    });
  },
  apply() {
    const waiting = registration?.waiting;
    if (!waiting) {
      window.location.reload();
      return;
    }
    navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), { once: true });
    waiting.postMessage({ type: "SKIP_WAITING" });
  },
};
