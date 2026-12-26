import { ref, shallowRef } from "vue";
import { type GuideExit, type GuideKind, type GuideOffer, guideKind, offerAfter } from "../lib/install-guide";
import { newBuildSaved } from "../lib/new-build";
import { isStandalone } from "../lib/push";
import { installedHere, launchTarget } from "../lib/pwa";

interface LaunchQueue {
  setConsumer(consumer: (params: { targetURL?: string }) => void): void;
}

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** Other bundles than this page's are saved and wait for the learner's "Update". */
export const updateReady = ref(false);
export const offline = ref(typeof navigator !== "undefined" && navigator.onLine === false);
const installPrompt = shallowRef<InstallPromptEvent | null>(null);
const installed = ref(false);
const GUIDE_OFFER_KEY = "polyglot.install.offer";

// At import, not on mount: Chrome fires beforeinstallprompt once, early, while settings still load.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt.value = event as InstallPromptEvent;
  });
  window.addEventListener("appinstalled", () => {
    installPrompt.value = null;
    installed.value = true;
    answerInstallOffer("done");
  });
  void installedHere(navigator).then((found) => {
    if (found) installed.value = true;
  });
  // launch_handler focus-existing brings an open window to the front instead of opening another one;
  // the launch's own address (a shortcut, a shared word) arrives here and is ours to open.
  (window as Window & { launchQueue?: LaunchQueue }).launchQueue?.setConsumer(({ targetURL }) => {
    const start = new URL("/translate/", window.location.origin).href;
    const target = targetURL ? launchTarget(targetURL, window.location.href, start) : null;
    if (target) window.location.assign(target);
  });
  // Outside Safari the installed app and the browser share storage: opening the app once quiets the browser's offer.
  if (isStandalone()) writeGuideOffer(offerAfter("done", Date.now()));
  window.addEventListener("online", () => (offline.value = false));
  window.addEventListener("offline", () => (offline.value = true));
}

let registration: ServiceWorkerRegistration | null = null;

async function offerNewBuild(): Promise<void> {
  // With no controller this is the first install, not an update: nothing old to replace.
  if (navigator.serviceWorker.controller && (await newBuildSaved())) updateReady.value = true;
}

function watchInstalling(worker: ServiceWorker): void {
  worker.addEventListener("statechange", () => {
    if (worker.state === "installed") void offerNewBuild();
  });
}

export async function registerServiceWorker(): Promise<void> {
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

// Telegram's in-app browser keeps the plain Safari/Chrome user agent; only its bridge object gives it away.
const TELEGRAM_BRIDGES = ["TelegramWebview", "TelegramWebviewProxy", "TelegramWebviewProxyProto"];

export const inTelegramBrowser = (): boolean => TELEGRAM_BRIDGES.some((name) => name in window);

export function currentGuideKind(): GuideKind {
  if (installed.value) return "none";
  return guideKind({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    standalone: isStandalone(),
    hasPrompt: installPrompt.value !== null,
    inAppBridge: inTelegramBrowser(),
  });
}

/** The install guide, opened by itself on a visit (`auto`) or from Settings. */
export const installGuide = ref<{ open: boolean; auto: boolean }>({ open: false, auto: false });

// Storage can throw (private mode, blocked site data); the guide then simply offers itself again next visit.
export function readGuideOffer(): GuideOffer {
  try {
    return JSON.parse(localStorage.getItem(GUIDE_OFFER_KEY) ?? "{}") as GuideOffer;
  } catch {
    return {};
  }
}

function writeGuideOffer(offer: GuideOffer): void {
  try {
    localStorage.setItem(GUIDE_OFFER_KEY, JSON.stringify(offer));
  } catch {
    // Nowhere to remember the choice: the guide comes back next visit.
  }
}

/** The learner answered this visit's install offer (the strip above the page, or the guide it opened). */
export const installOfferAnswered = ref(false);

/** `auto`: opened from the install offer, so closing it answers the offer too. */
export function openInstallGuide(auto: boolean): void {
  installGuide.value = { open: true, auto };
}

export function answerInstallOffer(exit: GuideExit): void {
  installOfferAnswered.value = true;
  writeGuideOffer(offerAfter(exit, Date.now()));
}

export function closeInstallGuide(exit: GuideExit): void {
  const { auto } = installGuide.value;
  installGuide.value = { open: false, auto };
  // Finishing or declining for good is remembered from Settings too; a mere close there leaves the visit offer alone.
  if (exit !== "later" || auto) answerInstallOffer(exit);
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
