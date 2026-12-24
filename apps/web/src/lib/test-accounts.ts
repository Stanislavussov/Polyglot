import { api } from "./api";
import { restoreAccountData, stashAccountData } from "./device-data";
import { flushOutbox } from "./outbox";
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
