import { ref } from "vue";
import {
  decideAutoSwitch,
  dismissOffer,
  isStandalone,
  markSwitchNoticeShown,
  offerDismissed,
  pushPermission,
  pushSupported,
  subscribeThisDevice,
  switchNoticeShown,
} from "./push";
import { reminders, settings } from "./settings-store";

/** The installed app asks to take the reminders over from Telegram. */
export const pushOffer = ref(false);
/** It has just done so by itself. */
export const pushSwitched = ref(false);

/** An installed app takes over reminders the learner already gets in Telegram. */
export async function autoSwitchToApp(): Promise<void> {
  const notif = reminders.value;
  if (!notif) return;
  const action = decideAutoSwitch({
    standalone: isStandalone(),
    supported: pushSupported(),
    pushAvailable: notif.pushPublicKey !== null,
    notificationsEnabled: notif.enabled,
    channel: notif.channel,
    permission: pushPermission(),
    dismissed: offerDismissed(),
  });
  if (action === "subscribe") await switchToApp();
  else if (action === "offer") pushOffer.value = true;
}

async function switchToApp(): Promise<void> {
  const key = settings.value?.notifications.pushPublicKey;
  if (!key) return;
  // One automatic switch per device: a later return to Telegram must stick.
  dismissOffer();
  const subscribed = await subscribeThisDevice(key, true).catch(() => false);
  if (subscribed && settings.value?.notifications.channel === "web" && !switchNoticeShown()) {
    markSwitchNoticeShown();
    pushSwitched.value = true;
  }
}

// The permission prompt must come from this tap: iOS ignores it otherwise.
export async function acceptPushOffer(): Promise<void> {
  pushOffer.value = false;
  await switchToApp();
}

export function declinePushOffer(): void {
  pushOffer.value = false;
  dismissOffer();
}
