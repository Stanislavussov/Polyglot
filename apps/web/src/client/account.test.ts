/**
 * @business Whoever signs out or switches accounts leaves nothing of theirs for the next person on this device, and an
 * admin gets their own back after a test account.
 */
import { beforeEach, describe, expect, it } from "vitest";
import type { Settings } from "../lib/types";
import { type Account, createAccount } from "./account";

let done: string[];
let leaves: "admin" | "test" | "other";
const push = { endpoint: "https://push/1", close: async () => void done.push("channel closed") };
let current: () => Promise<typeof push | null>;
let account: Account;
const says = (what: string) => async () => void done.push(what);

beforeEach(() => {
  done = [];
  leaves = "other";
  current = async () => push;
  account = createAccount({
    api: {
      createTestAccount: async () => ({ id: 9 }),
      async openTestAccount(id) {
        done.push(`test account ${id}`);
        return { id };
      },
      async leaveTestAccount() {
        done.push("left");
        return { id: 1 };
      },
      logout: says("signed out"),
      async pushUnsubscribe() {
        done.push("push address taken off");
        return {} as Settings;
      },
      openTestLink: async () => ({ id: 9, leaves }),
    },
    outbox: { flush: says("answers sent") },
    accountData: {
      forget: () => void done.push("all forgotten"),
      stash: () => void done.push("set aside"),
      restore: () => void done.push("put back"),
      forgetTest: () => void done.push("test forgotten"),
      claim: (id) => void done.push(`device of ${id}`),
    },
    pushChannel: { current: () => current() },
    pushes: { dismiss: () => void done.push("reminders stay") },
    pages: { replace: (address) => void done.push(address) },
  });
});

describe("whose the app is on this device", () => {
  it("signs out: the reminders first, then the answers, then everything kept here", async () => {
    await account.signOut();

    expect(done).toEqual([
      "push address taken off",
      "channel closed",
      "answers sent",
      "signed out",
      "all forgotten",
      "/login/",
    ]);
  });

  it("signs out of a device that cannot tell its reminders", async () => {
    current = () => Promise.reject(new Error("no service worker"));

    await account.signOut();

    expect(done).toEqual(["answers sent", "signed out", "all forgotten", "/login/"]);
  });

  it("sets the admin's own aside for a test account, and puts it back after", async () => {
    await account.openTest(4);
    expect(done).toEqual(["answers sent", "test account 4", "set aside", "reminders stay", "/translate/"]);

    done = [];
    await account.leaveTest();
    expect(done).toEqual(["answers sent", "left", "put back", "/settings/"]);
  });

  it("enters by a link over whoever was here: an admin's is kept, a test's is not, a learner's by the owner's name", async () => {
    const kept = { admin: "set aside", test: "test forgotten", other: "device of 9" } as const;
    for (const who of ["admin", "test", "other"] as const) {
      done = [];
      leaves = who;
      await account.enterByLink("token");
      expect(done, who).toEqual([kept[who], "reminders stay", "/translate/"]);
    }
  });
});
