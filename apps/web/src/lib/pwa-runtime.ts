import { ref, shallowRef } from "vue";
import { isStandalone } from "./push";
import { type InstallMethod, installMethod, isAppleMobile, launchTarget } from "./pwa";

interface LaunchQueue {
  setConsumer(consumer: (params: { targetURL?: string }) => void): void;
}

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** A new build is installed and waits for the learner's "Update". */
export const updateReady = ref(false);
export const offline = ref(typeof navigator !== "undefined" && navigator.onLine === false);
const installPrompt = shallowRef<InstallPromptEvent | null>(null);
const installed = ref(false);

// At import, not on mount: Chrome fires beforeinstallprompt once, early, while settings still load.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt.value = event as InstallPromptEvent;
  });
  window.addEventListener("appinstalled", () => {
    installPrompt.value = null;
    installed.value = true;
  });
  // launch_handler focus-existing brings an open window to the front instead of opening another one;
  // the launch's own address (a shortcut, a shared word) arrives here and is ours to open.
  (window as Window & { launchQueue?: LaunchQueue }).launchQueue?.setConsumer(({ targetURL }) => {
    const start = new URL("/translate/", window.location.origin).href;
    const target = targetURL ? launchTarget(targetURL, window.location.href, start) : null;
    if (target) window.location.assign(target);
  });
  window.addEventListener("online", () => (offline.value = false));
  window.addEventListener("offline", () => (offline.value = true));
}

let registration: ServiceWorkerRegistration | null = null;

function watchInstalling(worker: ServiceWorker): void {
  worker.addEventListener("statechange", () => {
    // With no controller this is the first install, not an update: nothing old to replace.
    if (worker.state === "installed" && navigator.serviceWorker.controller) updateReady.value = true;
  });
}

export async function registerServiceWorker(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  registration = await navigator.serviceWorker.register("/sw.js").catch(() => null);
  if (!registration) return;
  if (registration.waiting && navigator.serviceWorker.controller) updateReady.value = true;
  registration.addEventListener("updatefound", () => {
    if (registration?.installing) watchInstalling(registration.installing);
  });
  // An installed app can stay open for days; look for a new build whenever it comes back to the front.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void registration?.update().catch(() => undefined);
  });
}

export function applyUpdate(): void {
  const waiting = registration?.waiting;
  if (!waiting) {
    window.location.reload();
    return;
  }
  navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), { once: true });
  waiting.postMessage({ type: "SKIP_WAITING" });
}

export function currentInstallMethod(): InstallMethod {
  if (installed.value) return "none";
  return installMethod({
    standalone: isStandalone(),
    hasPrompt: installPrompt.value !== null,
    appleMobile: isAppleMobile(navigator.userAgent, navigator.maxTouchPoints),
  });
}

/** Resolves true when the learner accepted the browser's install window. */
export async function promptInstall(): Promise<boolean> {
  const event = installPrompt.value;
  if (!event) return false;
  // The browser allows one prompt per event.
  installPrompt.value = null;
  await event.prompt();
  return (await event.userChoice).outcome === "accepted";
}
