import { loginChallenge, loginCode, newLoginSecret, signInStartPayload } from "@polyglot/core/login-link";
import { ApiError } from "../platform/api";
import { isStandalone } from "./push";
import type { Me } from "./types";

const STORE_KEY = "polyglot.botSignIn";
const POLL_MS = 2000;
/** Long enough to find Telegram and answer; after it the page offers the buttons again. */
export const WAIT_MS = 10 * 60 * 1000;

export interface BotSignIn {
  /** Stays in this browser: whoever holds it collects the sign-in. */
  secret: string;
  code: string;
  /** The first press: from an installed app on a phone it goes straight to Telegram. */
  href: string;
  /** The bot's web address, which works without Telegram installed too. */
  webHref: string;
  botUrl: string;
}

async function botSignIn(secret: string, botUrl: string): Promise<BotSignIn> {
  const challenge = await loginChallenge(secret);
  const url = new URL(botUrl);
  const installed = isStandalone();
  const start = signInStartPayload(challenge, installed ? "app" : "page");
  url.searchParams.set("start", start);
  // A web address leaves an installed app through a browser, and Telegram's "back" then leads to that browser.
  // On a computer Telegram may live in a browser tab only, so there the web address stays.
  const direct = installed && navigator.maxTouchPoints > 0;
  const href = direct ? `tg://resolve?domain=${url.pathname.slice(1)}&start=${start}` : url.href;
  return { secret, code: loginCode(challenge), href, webHref: url.href, botUrl };
}

export const newBotSignIn = (botUrl: string): Promise<BotSignIn> => botSignIn(newLoginSecret(), botUrl);

export async function savedBotSignIn(
  botUrl: string,
  now: number,
): Promise<{ signIn: BotSignIn; since: number } | null> {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null") as { secret?: unknown; since?: unknown } | null;
    if (typeof saved?.secret !== "string" || typeof saved.since !== "number") return null;
    if (now - saved.since < WAIT_MS) return { signIn: await botSignIn(saved.secret, botUrl), since: saved.since };
  } catch {
    // Unreadable or blocked storage: start afresh.
  }
  forgetBotSignIn();
  return null;
}

export function forgetBotSignIn(): void {
  try {
    localStorage.removeItem(STORE_KEY);
  } catch {
    // Blocked storage held nothing.
  }
}

/** Asks until the learner confirms in the bot. Returns the function that stops it. */
export function pollBotSignIn(
  secret: string,
  since: number,
  claim: (secret: string) => Promise<{ me: Me | null }>,
  on: { signedIn: (me: Me) => void; ended: (reason: "expired" | "refused") => void },
): () => void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ secret, since }));
  } catch {
    // Not remembered: works while this page stays open.
  }
  let stopped = false;
  let asking = false;
  const stop = () => {
    stopped = true;
    clearInterval(timer);
    document.removeEventListener("visibilitychange", ask);
  };
  async function ask(): Promise<void> {
    // A phone freezes a hidden page's timers anyway; coming back asks at once.
    if (stopped || asking || document.visibilityState !== "visible") return;
    asking = true;
    try {
      const { me } = await claim(secret);
      if (stopped) return;
      if (me) {
        stop();
        forgetBotSignIn();
        on.signedIn(me);
        return;
      }
    } catch (error) {
      // Only a refusal is final (a deactivated account); a lost connection or a busy server is asked again.
      if (!stopped && error instanceof ApiError && error.status === 401) {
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
  const timer = setInterval(ask, POLL_MS);
  document.addEventListener("visibilitychange", ask);
  void ask();
  return stop;
}
