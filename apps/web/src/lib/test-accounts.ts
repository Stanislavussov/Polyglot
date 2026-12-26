import { api } from "../platform/api";
import { flushOutbox } from "../vue/outbox";
import { claimDevice, forgetTestAccountData, restoreAccountData, stashAccountData } from "./device-data";
import { dismissOffer } from "./push";

/** Switches this browser to a test account: a new one, or the one with this id. */
export async function openTestAccount(id?: number): Promise<void> {
  // Answers still on this device belong to the admin, so they go before the session changes.
  await flushOutbox();
  await (id === undefined ? api.createTestAccount() : api.openTestAccount(id));
  stashAccountData();
  // An installed app would otherwise move this device's reminders to the test account by itself.
  dismissOffer();
  window.location.replace("/translate/");
}

export async function leaveTestAccount(): Promise<void> {
  await flushOutbox();
  await api.leaveTestAccount();
  restoreAccountData();
  window.location.replace("/settings/");
}

/** A one-time link from the admin panel, on whatever device it was opened. */
export async function enterByTestLink(token: string): Promise<void> {
  const { id, leaves } = await api.openTestLink(token);
  // Nothing is sent first, unlike above: this page may have no session. An admin's unsent answers are set aside too.
  if (leaves === "admin") stashAccountData();
  else if (leaves === "test") forgetTestAccountData();
  else claimDevice(id);
  dismissOffer();
  window.location.replace("/translate/");
}
