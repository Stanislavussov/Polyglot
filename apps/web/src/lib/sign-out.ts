import { api } from "../platform/api";
import { flushOutbox } from "../vue/outbox";
import { forgetAccountData } from "./device-data";
import { pushSupported } from "./push";

// A service worker that never became ready must not hold the learner on the page.
const PUSH_LOOKUP_TIMEOUT_MS = 3000;
const OUTBOX_TIMEOUT_MS = 3000;

async function currentPushSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const registration = await Promise.race([
    navigator.serviceWorker.getRegistration(),
    new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), PUSH_LOOKUP_TIMEOUT_MS)),
  ]);
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/**
 * Signs out and leaves nothing of the learner on this device: without dropping the
 * push subscription, the next person here would get this learner's reminders.
 */
export async function signOut(): Promise<void> {
  const subscription = await currentPushSubscription().catch(() => null);
  if (subscription) {
    await api.pushUnsubscribe(subscription.endpoint).catch(() => undefined);
    await subscription.unsubscribe().catch(() => false);
  }
  // Answers still on this device are wiped below, so they go first; without a network signing out must still work.
  await Promise.race([flushOutbox(), new Promise((resolve) => setTimeout(resolve, OUTBOX_TIMEOUT_MS))]);
  // Even if the call fails the cookie may be gone; the login page re-checks the session either way.
  await api.logout().catch(() => undefined);
  forgetAccountData();
  window.location.replace("/login/");
}
