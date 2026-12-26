/**
 * @business The page waits for the "yes" given in the bot and signs in by itself, in the window it was opened in.
 */
import { loginChallenge, loginCode, readSignInStartPayload } from "@polyglot/core/login-link";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../platform/api";
import { newBotSignIn, pollBotSignIn, savedBotSignIn, WAIT_MS } from "./bot-sign-in";
import type { Me } from "./types";

const BOT = "https://t.me/bot";
const ME = { id: 7 } as Me;
let page: EventTarget & { visibilityState: string };

beforeEach(() => {
  vi.useFakeTimers();
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
    removeItem: (key: string) => kept.delete(key),
  });
  page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  vi.stubGlobal("document", page);
  openedIn("browser");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const openedIn = (where: "browser" | "phone app" | "computer app") => {
  vi.stubGlobal("navigator", { maxTouchPoints: where === "computer app" ? 0 : 5 });
  vi.stubGlobal("window", { matchMedia: () => ({ matches: where !== "browser" }) });
};

const handlers = () => ({ signedIn: vi.fn(), ended: vi.fn() });

describe("signing in through the bot", () => {
  it("links to the bot with the challenge and shows the code the bot will show", async () => {
    const signIn = await newBotSignIn(BOT);
    const challenge = await loginChallenge(signIn.secret);
    expect(readSignInStartPayload(new URL(signIn.href).searchParams.get("start") ?? "")).toEqual({
      challenge,
      from: "page",
    });
    expect(signIn.code).toBe(loginCode(challenge));
    expect(signIn.href).not.toContain(signIn.secret);
  });

  it("goes from an installed phone app straight to Telegram, with no browser in between", async () => {
    openedIn("phone app");
    const signIn = await newBotSignIn(BOT);
    const url = new URL(signIn.href);
    expect(`${url.protocol}//${url.host}`).toBe("tg://resolve");
    expect(url.searchParams.get("domain")).toBe("bot");
    expect(readSignInStartPayload(url.searchParams.get("start") ?? "")?.from).toBe("app");
    expect(signIn.webHref).toMatch(/^https:\/\/t\.me\/bot\?start=signapp_/);
  });

  it("keeps the web address in an app installed on a computer, where Telegram may be a browser tab", async () => {
    openedIn("computer app");
    expect((await newBotSignIn(BOT)).href).toMatch(/^https:\/\/t\.me\/bot\?start=signapp_/);
  });

  it("signs in once after the yes, riding out a lost connection", async () => {
    const claim = vi
      .fn()
      .mockResolvedValueOnce({ me: null })
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValue({ me: ME });
    const on = handlers();
    pollBotSignIn("s", Date.now(), claim, on);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(on.signedIn).toHaveBeenCalledExactlyOnceWith(ME);
    expect(claim).toHaveBeenCalledTimes(3);
    expect(await savedBotSignIn(BOT, Date.now())).toBeNull();
  });

  it("asks at once when the learner comes back from Telegram, and not while the page is hidden", async () => {
    page.visibilityState = "hidden";
    const claim = vi.fn().mockResolvedValue({ me: ME });
    const on = handlers();
    pollBotSignIn("s", Date.now(), claim, on);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(claim).not.toHaveBeenCalled();
    page.visibilityState = "visible";
    page.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(0);
    expect(on.signedIn).toHaveBeenCalledOnce();
  });

  it("picks the same sign-in up after the app was restarted, until the wait is over", async () => {
    const signIn = await newBotSignIn(BOT);
    const since = Date.now();
    pollBotSignIn(signIn.secret, since, vi.fn().mockResolvedValue({ me: null }), handlers())();
    expect(await savedBotSignIn(BOT, since + 1000)).toEqual({ signIn, since });
    expect(await savedBotSignIn(BOT, since + WAIT_MS)).toBeNull();
  });

  it("stops when nobody answers and when the account is refused", async () => {
    const silent = handlers();
    pollBotSignIn("s", Date.now(), vi.fn().mockResolvedValue({ me: null }), silent);
    await vi.advanceTimersByTimeAsync(WAIT_MS + 5000);
    expect(silent.ended).toHaveBeenCalledExactlyOnceWith("expired");

    const refused = handlers();
    pollBotSignIn("s", Date.now(), vi.fn().mockRejectedValue(new ApiError(401, {})), refused);
    await vi.advanceTimersByTimeAsync(5000);
    expect(refused.ended).toHaveBeenCalledExactlyOnceWith("refused");
  });
});
