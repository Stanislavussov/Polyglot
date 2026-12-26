import { isApiError } from "../lib/api-error";
import type { TestAccount } from "../lib/types";
import type { Account } from "./account";
import type { Api } from "./api";
import type { Language } from "./language";
import type { Texts } from "./ports";
import { createStore, type Store } from "./store";
import type { Toasts } from "./toasts";

export interface TestAccountsState {
  items: readonly TestAccount[];
  busy: boolean;
  /** A text key. */
  problem: string | null;
}

export interface TestAccounts extends Store<TestAccountsState> {
  load: () => Promise<void>;
  /** A new one, or the one with this id. */
  open: (id?: number) => Promise<void>;
  remove: (id: number) => Promise<void>;
}

export function createTestAccounts(ports: {
  api: Pick<Api, "deleteTestAccount" | "testAccounts">;
  account: Pick<Account, "openTest">;
  toasts: Pick<Toasts, "done">;
  language: Pick<Language, "t">;
}): TestAccounts {
  const { api, account, toasts, language } = ports;
  const { get, set, subscribe } = createStore<TestAccountsState>({ items: [], busy: false, problem: null });

  async function run(action: () => Promise<void>): Promise<void> {
    set({ busy: true, problem: null });
    try {
      await action();
    } catch (error) {
      const paid = isApiError(error) && error.status === 409;
      set({ problem: paid ? "web.testAccounts.paid" : "web.common.error" });
    } finally {
      set({ busy: false });
    }
  }

  return {
    get,
    subscribe,
    load: () => run(async () => set({ items: (await api.testAccounts()).items })),
    open: (id) => run(() => account.openTest(id)),
    remove: (id) =>
      run(async () => {
        await api.deleteTestAccount(id);
        set({ items: get().items.filter((item) => item.id !== id) });
        toasts.done(language.t("web.testAccounts.deleted"));
      }),
  };
}

export type TestLinkState = "idle" | "busy" | "failed" | "gone";

export interface TestLink extends Store<{ ready: boolean; state: TestLinkState }> {
  /** Ready once its language is known, so the text does not change under the reader's eyes. */
  open: () => Promise<void>;
  enter: () => Promise<void>;
}

/** The page a one-time link opens; without a token there is nothing to enter by. */
export function createTestLink(
  ports: {
    account: Pick<Account, "enterByLink">;
    language: Pick<Language, "choose">;
    texts: Pick<Texts, "ofDevice">;
  },
  token: string,
): TestLink {
  const { account, language, texts } = ports;
  const { get, set, subscribe } = createStore<{ ready: boolean; state: TestLinkState }>({
    ready: false,
    state: token ? "idle" : "gone",
  });
  return {
    get,
    subscribe,
    async open() {
      // As on the login page: nobody's settings are known here. English stays if the language does not load.
      await language.choose(texts.ofDevice().slice(0, 2)).catch(() => undefined);
      set({ ready: true });
    },
    async enter() {
      set({ state: "busy" });
      try {
        await account.enterByLink(token);
      } catch (error) {
        set({ state: isApiError(error) && error.status === 404 ? "gone" : "failed" });
      }
    },
  };
}

/** The way out of a test account, over every page of it. */
export interface TestAccountExit extends Store<{ leaving: boolean; failed: boolean }> {
  leave: () => Promise<void>;
}

export function createTestAccountExit({ account }: { account: Pick<Account, "leaveTest"> }): TestAccountExit {
  const { get, set, subscribe } = createStore({ leaving: false, failed: false });
  return {
    get,
    subscribe,
    async leave() {
      set({ leaving: true, failed: false });
      try {
        await account.leaveTest();
      } catch {
        set({ leaving: false, failed: true });
      }
    },
  };
}
