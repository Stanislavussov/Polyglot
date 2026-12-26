import { isApiError } from "../lib/api-error";
import { withRetries } from "../lib/retry";
import type { Me, TelegramLoginUser } from "../lib/types";
import type { AccountData } from "./account-data";
import type { Api } from "./api";
import { type BotSignIn, createBotSignIns } from "./bot-sign-in";
import type { Device, Passkeys, SignInDoors } from "./device-ports";
import type { Language } from "./language";
import type { DeviceStorage, Pages, Presence, Texts } from "./ports";
import type { SecondWay } from "./second-way";
import type { SettingsScreen } from "./settings";
import { createStore, type Store } from "./store";

type PasskeyFailure = "cancelled" | "on-device" | "failed";

/** The browser says the same for "closed the window", "waited too long" and "no passkey here". */
export function passkeyFailure(error: unknown): PasskeyFailure {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "AbortError") return "cancelled";
  return name === "InvalidStateError" ? "on-device" : "failed";
}

export interface Doors extends Store<{ telegram: "loading" | "ready" | "failed" }> {
  /** Telegram's window has to be there before the press that opens it. False: it cannot be. */
  prepare: () => Promise<boolean>;
  /** False: it did not open. */
  openTelegram: (botId: number, onResult: (user: TelegramLoginUser | null) => void) => boolean;
  /** Google answers by opening the page again. */
  openGoogle: (clientId: string) => boolean;
}

/** The buttons of Telegram and Google, wherever they stand. */
export function createDoors(ports: { signInDoors: SignInDoors; language: Pick<Language, "code"> }): Doors {
  const { signInDoors, language } = ports;
  const { get, set, subscribe } = createStore<{ telegram: "loading" | "ready" | "failed" }>({ telegram: "loading" });
  return {
    get,
    subscribe,
    async prepare() {
      try {
        await signInDoors.telegram.load();
        set({ telegram: "ready" });
        return true;
      } catch {
        set({ telegram: "failed" });
        return false;
      }
    },
    openTelegram: (botId, onResult) => signInDoors.telegram.open(botId, language.code(), onResult),
    openGoogle(clientId) {
      try {
        signInDoors.google.open(clientId, language.code());
        return true;
      } catch {
        return false;
      }
    },
  };
}

export type LoginNotice = "signing-in" | "failed" | "cancelled" | "other-device" | "unavailable";
const NOTICE_TEXT: Record<Exclude<LoginNotice, "signing-in">, string> = {
  failed: "web.login.failed",
  cancelled: "web.login.cancelled",
  "other-device": "web.passkey.otherDevice",
  unavailable: "web.login.unavailable",
};
/** A text key. */
export const noticeText = ({ notice }: LoginState): string | null =>
  notice && notice !== "signing-in" ? NOTICE_TEXT[notice] : null;

interface Ways {
  botId: number;
  botSignIn: BotSignIn;
  googleClientId: string | null;
  passkey: boolean;
}

export interface LoginState {
  ways: Ways | null;
  devLogin: boolean;
  notice: LoginNotice | null;
  /** The sign-in the learner went to confirm in the bot. */
  waiting: BotSignIn | null;
  choosingPasskey: boolean;
  phoneReady: boolean;
}

export interface Login extends Store<LoginState> {
  open: () => Promise<void>;
  enterAsDeveloper: () => Promise<void>;
  waitForBot: () => void;
  stopWaiting: () => Promise<void>;
  choosePasskey: (choosing: boolean) => void;
  usePasskey: () => Promise<void>;
  /** Signs up. */
  makePasskey: () => Promise<void>;
  /** Telegram's window that asks for a phone number. */
  openPhone: () => void;
  unavailable: () => void;
  stop: () => void;
}

/** The page where one signs in. `next`: where it leads. */
export function createLogin(
  ports: {
    api: Pick<
      Api,
      | "authConfig"
      | "claimBotSignIn"
      | "devLogin"
      | "loginWithGoogle"
      | "loginWithPasskey"
      | "loginWithTelegram"
      | "me"
      | "newPasskeyRequest"
      | "passkeyRequest"
      | "signUpWithPasskey"
    >;
    accountData: Pick<AccountData, "claim">;
    device: Device;
    language: Pick<Language, "choose" | "code">;
    pages: Pick<Pages, "replace">;
    passkeys: Passkeys;
    presence: Presence;
    secondWay: Pick<SecondWay, "offer">;
    signInDoors: SignInDoors;
    storage: DeviceStorage;
    texts: Pick<Texts, "ofDevice">;
  },
  next: string,
): Login {
  const { api, accountData, device, language, pages, passkeys, secondWay, signInDoors, texts } = ports;
  const { telegram, google } = signInDoors;
  const bot = createBotSignIns(ports);
  const { get, set, subscribe } = createStore<LoginState>({
    ways: null,
    devLogin: false,
    notice: null,
    waiting: null,
    choosingPasskey: false,
    phoneReady: false,
  });
  // Telegram's phone-number window cannot be finished in Telegram's own browser, which covers the chat with the
  // confirmation, nor in an installed app, where it opens as a separate browser that cannot answer this page.
  const phoneWorks = () => !device.inTelegram() && !device.installed();
  let stopPolling: (() => void) | null = null;

  async function enter(
    login: () => Promise<Me>,
    { whenCancelled = "cancelled", isNew = false }: { whenCancelled?: LoginNotice; isNew?: boolean } = {},
  ): Promise<void> {
    set({ notice: "signing-in" });
    try {
      const me = await login();
      accountData.claim(me.id);
      // After claiming, which clears what the last person left here.
      if (isNew) secondWay.offer();
      await language.choose(me.interfaceLang);
      pages.replace(next);
    } catch (error) {
      set({ notice: passkeyFailure(error) === "cancelled" ? whenCancelled : "failed" });
    }
  }

  function waitFor(signIn: BotSignIn, since: number): void {
    stopPolling?.();
    set({ notice: null, waiting: signIn });
    stopPolling = bot.poll(signIn.secret, since, {
      signedIn: (me) => {
        set({ waiting: null });
        void enter(async () => me);
      },
      ended: (reason) => {
        void stopWaiting();
        set({ notice: reason === "expired" ? "cancelled" : "failed" });
      },
    });
  }

  /** The next try gets a new link: a confirmation given to this one must not sign anyone in later. */
  async function stopWaiting(): Promise<void> {
    stopPolling?.();
    stopPolling = null;
    bot.forget();
    const { waiting } = get();
    set({ waiting: null });
    if (!get().ways || !waiting) return;
    const botSignIn = await bot.begin(waiting.botUrl);
    const { ways } = get();
    if (ways) set({ ways: { ...ways, botSignIn } });
  }

  async function showWays(): Promise<void> {
    try {
      // A server restarting for a deploy is back in seconds: wait for it before giving up.
      const auth = await withRetries(() => api.authConfig(), [1000, 3000]);
      set({ devLogin: auth.devLogin });
      // A local run cannot use Telegram (it refuses localhost as a bot domain), so dev login replaces it.
      if (auth.devLogin) return;
      // An installed app may be restarted while the learner is in Telegram: pick the same sign-in up again.
      const saved = await bot.saved(auth.botLoginUrl, Date.now());
      const botSignIn = saved?.signIn ?? (await bot.begin(auth.botLoginUrl));
      const { botId, googleClientId } = auth;
      set({ ways: { botId, botSignIn, googleClientId, passkey: auth.passkey && passkeys.work() } });
      if (saved) waitFor(saved.signIn, saved.since);
      // A blocked telegram.org only takes this second way away.
      if (phoneWorks())
        void telegram.load().then(
          () => set({ phoneReady: true }),
          () => undefined,
        );
    } catch {
      set({ notice: "unavailable" });
    }
  }

  return {
    get,
    subscribe,
    stopWaiting,
    async open() {
      // Before anything else: inside Telegram's popup this hands the login back and closes the window.
      const user = telegram.fromBot() ?? telegram.returned();
      const returned = google.returned();
      // The page is already leaving for Settings, where Google was being added.
      if (returned.kind === "elsewhere") return;
      await language.choose(texts.ofDevice().slice(0, 2));
      const credential = returned.kind === "here" ? returned.credential : null;
      if (user || credential) {
        await enter(() => (user ? api.loginWithTelegram(user) : api.loginWithGoogle(credential ?? "")));
        // Refused (an old link, say): without the buttons "try again" would be a dead end.
        if (get().notice === "failed") await showWays();
        return;
      }
      // An open session skips the login; the lookup is silent on 401 because this is the login page.
      if (await api.me().catch(() => null)) {
        pages.replace(next);
        return;
      }
      await showWays();
      if (returned.kind === "refused" && !get().notice) set({ notice: "failed" });
    },
    enterAsDeveloper: () => enter(api.devLogin),
    waitForBot() {
      const { ways } = get();
      if (ways) waitFor(ways.botSignIn, Date.now());
    },
    choosePasskey: (choosingPasskey) => set({ notice: null, choosingPasskey }),
    usePasskey: () =>
      enter(async () => api.loginWithPasskey(await passkeys.use(await api.passkeyRequest())), {
        whenCancelled: "other-device",
      }),
    makePasskey: () =>
      enter(async () => api.signUpWithPasskey(await passkeys.make(await api.newPasskeyRequest())), { isNew: true }),
    openPhone() {
      const { ways } = get();
      const onResult = (user: TelegramLoginUser | null) => {
        if (user) void enter(() => api.loginWithTelegram(user));
        else set({ notice: "cancelled" });
      };
      if (ways && !telegram.open(ways.botId, language.code(), onResult)) set({ notice: "unavailable" });
    },
    unavailable: () => set({ notice: "unavailable" }),
    stop: () => stopPolling?.(),
  };
}

/** What can still be added; null and false: nothing to offer. */
interface Offered {
  botId: number | null;
  googleClientId: string | null;
  passkey: boolean;
}

export interface SignInMethodsState {
  /** Those the account has. */
  methods: readonly string[];
  offered: Offered | null;
  linking: boolean;
  /** A text key. */
  problem: string | null;
  /** The learner is to see them: asked for, or an answer came for them. */
  open: boolean;
}

/** They would lose the account with this device. */
export const onlyPasskey = ({ methods }: SignInMethodsState): boolean =>
  methods.length === 1 && methods[0] === "passkey";

export interface SignInMethods extends Store<SignInMethodsState> {
  load: () => Promise<void>;
  show: (open: boolean) => void;
  addTelegram: (user: TelegramLoginUser) => Promise<void>;
  addPasskey: () => Promise<void>;
  unavailable: () => void;
}

/** The ways to sign in to the account that is open. */
export function createSignInMethods(ports: {
  api: Pick<Api, "authConfig" | "linkGoogle" | "linkPasskey" | "linkPasskeyRequest" | "linkTelegram" | "signInMethods">;
  passkeys: Passkeys;
  secondWay: Pick<SecondWay, "end" | "takeSheet">;
  settings: Pick<SettingsScreen, "load">;
  signInDoors: SignInDoors;
}): SignInMethods {
  const { api, passkeys, secondWay, settings, signInDoors } = ports;
  const { get, set, subscribe } = createStore<SignInMethodsState>({
    methods: [],
    offered: null,
    linking: false,
    problem: null,
    open: secondWay.takeSheet(),
  });

  const without = (offered: Offered, methods: readonly string[]): Offered => ({
    ...offered,
    botId: methods.includes("telegram") ? null : offered.botId,
    googleClientId: methods.includes("google") ? null : offered.googleClientId,
  });

  function problemOf(error: unknown): string | null {
    const failure = passkeyFailure(error);
    if (failure === "cancelled") return null;
    if (failure === "on-device") return "web.passkey.onDevice";
    // That Telegram or Google already has its own account. We never merge two accounts.
    return isApiError(error) && error.status === 409 ? "web.methods.taken" : "web.common.error";
  }

  async function link(add: () => Promise<{ methods: string[] }>): Promise<void> {
    set({ problem: null, linking: true });
    try {
      const { methods } = await add();
      const { offered } = get();
      set({ methods, offered: offered && without(offered, methods) });
      if (methods.length > 1) secondWay.end();
      // With Telegram come the reminders; a failure only leaves their row for the next visit.
      void settings.load().catch(() => undefined);
    } catch (error) {
      set({ problem: problemOf(error) });
    } finally {
      set({ linking: false });
    }
  }
  const addTelegram = (user: TelegramLoginUser) => link(() => api.linkTelegram(user));

  return {
    get,
    subscribe,
    addTelegram,
    show: (open) => set({ open }),
    async load() {
      // Telegram may come back to this page with the login in the address instead of a message from its window.
      const user = signInDoors.telegram.returned();
      const google = signInDoors.google.returned();
      // The learner left from this sheet, so the answer waits in it.
      if (user || google.kind === "here") set({ open: true });
      try {
        const [auth, { methods }] = await Promise.all([api.authConfig(), api.signInMethods()]);
        // A local run cannot use Telegram (it refuses localhost as a bot domain).
        const botId = auth.devLogin ? null : auth.botId;
        const passkey = auth.passkey && passkeys.work();
        const offered = without({ botId, googleClientId: auth.googleClientId, passkey }, methods);
        set({ methods, offered });
        if (user && offered.botId !== null) await addTelegram(user);
        const credential = google.kind === "here" ? google.credential : null;
        if (credential) await link(() => api.linkGoogle(credential));
      } catch {
        set({ problem: "web.common.error" });
      }
    },
    addPasskey: () => link(async () => api.linkPasskey(await passkeys.make(await api.linkPasskeyRequest()))),
    unavailable: () => set({ problem: "web.common.error" }),
  };
}
