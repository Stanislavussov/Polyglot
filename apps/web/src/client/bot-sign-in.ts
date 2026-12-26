import { loginChallenge, loginCode, newLoginSecret, signInStartPayload } from "@polyglot/core/login-link";
import { isApiError } from "../lib/api-error";
import type { Me } from "../lib/types";
import type { Api } from "./api";
import type { Device } from "./device-ports";
import type { DeviceStorage, Presence } from "./ports";

const STORE_KEY = "polyglot.botSignIn";
const POLL_MS = 2000;
/** Long enough to find Telegram and answer; after it the page offers the buttons again. */
export const WAIT_MS = 10 * 60 * 1000;

export interface BotSignIn {
  /** Stays on this device: whoever holds it collects the sign-in. */
  secret: string;
  code: string;
  /** The first press: from an installed app on a phone it goes straight to Telegram. */
  href: string;
  /** The bot's web address, which works without Telegram installed too. */
  webHref: string;
  botUrl: string;
}

export interface BotSignIns {
  begin: (botUrl: string) => Promise<BotSignIn>;
  /** The one the learner was in the middle of when the app was closed. */
  saved: (botUrl: string, now: number) => Promise<{ signIn: BotSignIn; since: number } | null>;
  forget: () => void;
  /** Asks until the learner confirms in the bot. Returns the function that stops it. */
  poll: (
    secret: string,
    since: number,
    on: { signedIn: (me: Me) => void; ended: (reason: "expired" | "refused") => void },
  ) => () => void;
}

export function createBotSignIns(ports: {
  api: Pick<Api, "claimBotSignIn">;
  storage: DeviceStorage;
  presence: Pick<Presence, "follow" | "here">;
  device: Pick<Device, "installed" | "touchPoints">;
}): BotSignIns {
  const { api, storage, presence, device } = ports;
  const forget = () => void storage.set(STORE_KEY, null);

  async function signInWith(secret: string, botUrl: string): Promise<BotSignIn> {
    const challenge = await loginChallenge(secret);
    const installed = device.installed();
    const start = signInStartPayload(challenge, installed ? "app" : "page");
    const webHref = `${botUrl}?start=${start}`;
    // A web address leaves an installed app through a browser, and Telegram's "back" then leads to that browser.
    // On a computer Telegram may live in a browser tab only, so there the web address stays.
    const direct = installed && device.touchPoints() > 0;
    const bot = botUrl.split("/").at(-1);
    const href = direct ? `tg://resolve?domain=${bot}&start=${start}` : webHref;
    return { secret, code: loginCode(challenge), href, webHref, botUrl };
  }

  return {
    forget,
    begin: (botUrl) => signInWith(newLoginSecret(), botUrl),
    async saved(botUrl, now) {
      try {
        const kept = JSON.parse(storage.get(STORE_KEY) ?? "null") as { secret?: unknown; since?: unknown } | null;
        if (typeof kept?.secret !== "string" || typeof kept.since !== "number") return null;
        if (now - kept.since < WAIT_MS) return { signIn: await signInWith(kept.secret, botUrl), since: kept.since };
      } catch {
        // Unreadable: start afresh.
      }
      forget();
      return null;
    },
    poll(secret, since, on) {
      storage.set(STORE_KEY, JSON.stringify({ secret, since }));
      let stopped = false;
      let asking = false;
      async function ask(): Promise<void> {
        // A phone freezes a hidden page's timers anyway; coming back asks at once.
        if (stopped || asking || !presence.here()) return;
        asking = true;
        try {
          const { me } = await api.claimBotSignIn(secret);
          if (stopped) return;
          if (me) {
            stop();
            forget();
            on.signedIn(me);
            return;
          }
        } catch (error) {
          // Only a refusal is final (a deactivated account); a lost connection or a busy server is asked again.
          if (!stopped && isApiError(error) && error.status === 401) {
            stop();
            on.ended("refused");
            return;
          }
        } finally {
          asking = false;
        }
        if (!stopped && Date.now() - since >= WAIT_MS) {
          stop();
          on.ended("expired");
        }
      }
      const timer = setInterval(() => void ask(), POLL_MS);
      const unfollow = presence.follow(() => void ask());
      function stop(): void {
        stopped = true;
        clearInterval(timer);
        unfollow();
      }
      void ask();
      return stop;
    },
  };
}
