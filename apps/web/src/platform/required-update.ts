import { WEB_RELEASE, WEB_RELEASE_HEADER } from "@polyglot/core/web-release";
import type { Release } from "../client/ports";
import { createStore } from "../client/store";

/** `required`: this page is too old for the server, and nothing on it may be used until it is updated. */
const { get, set, subscribe } = createStore({ required: false });

/** True when the answer came from a server this page cannot work with. */
export function outdatedBy(response: Response): boolean {
  // Only a newer server counts: an older one, met while a deploy is under way, gives nothing to update to.
  if (Number(response.headers.get(WEB_RELEASE_HEADER)) > WEB_RELEASE) set({ required: true });
  return get().required;
}

const SLOW_MS = 20_000;

/** Resolves on the event, or after a while without it: a stuck browser must not keep the learner on the old page. */
const once = (target: EventTarget, event: string, done: () => boolean) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, SLOW_MS);
    target.addEventListener(event, () => done() && resolve());
  });

/** Loads the newest site whatever this device has saved. Throws with no connection, leaving the saved pages alone. */
export async function updateNow(): Promise<void> {
  const registration = await navigator.serviceWorker?.getRegistration();
  if (registration) {
    await registration.update();
    const { installing } = registration;
    if (installing) await once(installing, "statechange", () => installing.state !== "installing");
    if (registration.waiting) {
      const taken = once(navigator.serviceWorker, "controllerchange", () => true);
      registration.waiting.postMessage({ type: "SKIP_WAITING" });
      await taken;
    } else {
      // No new worker to hand over to: without its saved pages the old one takes them from the network.
      // Not unregistered, as that would also end this device's notifications.
      const shells = (await caches.keys()).filter((name) => name.startsWith("shell-"));
      await Promise.all(shells.map((name) => caches.delete(name)));
    }
  }
  window.location.reload();
}

export const release: Release = { get, subscribe, update: updateNow };
