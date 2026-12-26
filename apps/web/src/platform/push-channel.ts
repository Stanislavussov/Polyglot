import type { PushChannel } from "../client/device-ports";

/** The VAPID key arrives base64url-encoded; `subscribe` wants the raw bytes. */
export function urlB64ToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padded = `${base64Url}${"=".repeat((4 - (base64Url.length % 4)) % 4)}`.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

const after = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// `ready` never settles when the worker failed to install (blocked storage, a dev server): the switch would
// spin for good. Past this the call fails and the page shows its ordinary error.
const WORKER_READY_TIMEOUT_MS = 10_000;
// A service worker that never became ready must not hold the learner on the page.
const LOOKUP_TIMEOUT_MS = 3000;

async function workerReady(): Promise<ServiceWorkerRegistration> {
  const worker = await Promise.race([navigator.serviceWorker.ready, after(WORKER_READY_TIMEOUT_MS)]);
  if (!worker) throw new Error("service worker not ready");
  return worker;
}

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export const pushChannel: PushChannel = {
  supported,
  permission: () => (supported() ? Notification.permission : "denied"),
  async open(publicKey) {
    if (Notification.permission !== "granted" && (await Notification.requestPermission()) !== "granted") return null;
    const { pushManager } = await workerReady();
    const subscription =
      (await pushManager.getSubscription()) ??
      (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(publicKey) }));
    const { endpoint, keys } = subscription.toJSON();
    return endpoint && keys?.p256dh && keys.auth ? { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } } : null;
  },
  async current() {
    if (!supported()) return null;
    const worker = await Promise.race([navigator.serviceWorker.getRegistration(), after(LOOKUP_TIMEOUT_MS)]);
    const subscription = await worker?.pushManager.getSubscription();
    return subscription ? { endpoint: subscription.endpoint, close: () => subscription.unsubscribe() } : null;
  },
};
