import type { AccountData } from "./account-data";
import type { Api } from "./api";
import type { PushChannel } from "./device-ports";
import type { Outbox } from "./outbox";
import type { Pages } from "./ports";
import type { Pushes } from "./pushes";

const OUTBOX_TIMEOUT_MS = 3000;

/** Whose the app is on this device, and how that changes. */
export interface Account {
  /**
   * Signs out and leaves nothing of the learner on this device: without closing the push channel, the next person here
   * would get this learner's reminders.
   */
  signOut: () => Promise<void>;
  /** Switches this device to a test account: a new one, or the one with this id. */
  openTest: (id?: number) => Promise<void>;
  leaveTest: () => Promise<void>;
  /** A one-time link from the admin panel, on whatever device it was opened. */
  enterByLink: (token: string) => Promise<void>;
}

export function createAccount(ports: {
  api: Pick<
    Api,
    "createTestAccount" | "leaveTestAccount" | "logout" | "openTestAccount" | "openTestLink" | "pushUnsubscribe"
  >;
  outbox: Pick<Outbox, "flush">;
  accountData: AccountData;
  pushChannel: Pick<PushChannel, "current">;
  pushes: Pick<Pushes, "dismiss">;
  pages: Pick<Pages, "replace">;
}): Account {
  const { api, outbox, accountData, pushChannel, pushes, pages } = ports;

  return {
    async signOut() {
      const channel = await pushChannel.current().catch(() => null);
      if (channel) {
        await api.pushUnsubscribe(channel.endpoint).catch(() => undefined);
        await channel.close().catch(() => undefined);
      }
      // Answers still on this device are wiped below, so they go first; without a network signing out must still work.
      await Promise.race([outbox.flush(), new Promise<void>((resolve) => setTimeout(resolve, OUTBOX_TIMEOUT_MS))]);
      // Even if the call fails the session may be gone; the login page re-checks it either way.
      await api.logout().catch(() => undefined);
      accountData.forget();
      pages.replace("/login/");
    },
    async openTest(id) {
      // Answers still on this device belong to the admin, so they go before the session changes.
      await outbox.flush();
      await (id === undefined ? api.createTestAccount() : api.openTestAccount(id));
      accountData.stash();
      // An installed app would otherwise move this device's reminders to the test account by itself.
      pushes.dismiss();
      pages.replace("/translate/");
    },
    async leaveTest() {
      await outbox.flush();
      await api.leaveTestAccount();
      accountData.restore();
      pages.replace("/settings/");
    },
    async enterByLink(token) {
      const { id, leaves } = await api.openTestLink(token);
      // Nothing is sent first, unlike above: this page may have no session. An admin's unsent answers are set aside too.
      if (leaves === "admin") accountData.stash();
      else if (leaves === "test") accountData.forgetTest();
      else accountData.claim(id);
      pushes.dismiss();
      pages.replace("/translate/");
    },
  };
}
