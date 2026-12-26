/**
 * @business The page waits for the "yes" given in the bot and signs in by itself, in the window it was opened in.
 */
import { loginChallenge, loginCode, readSignInStartPayload } from "@polyglot/core/login-link";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../lib/api-error";
import type { Me } from "../lib/types";
import { type BotSignIns, createBotSignIns, WAIT_MS } from "./bot-sign-in";

const BOT = "https://t.me/bot";
const ME = { id: 7 } as Me;
const claim = vi.fn();
let here = true;
let look: (here: boolean) => void = () => undefined;
let where: "browser" | "phone app" | "computer app";
let bot: BotSignIns;

beforeEach(() => {
  vi.useFakeTimers();
  claim.mockReset();
  here = true;
  where = "browser";
  const kept = new Map<string, string>();
  bot = createBotSignIns({
    api: { claimBotSignIn: claim },
    storage: {
      get: (key) => kept.get(key) ?? null,
      set: (key, value) => (value === null ? kept.delete(key) : Boolean(kept.set(key, value))),
    },
    presence: {
      here: () => here,
      follow(listener) {
        look = listener;
        return () => undefined;
      },
    },
    device: { installed: () => where !== "browser", touchPoints: () => (where === "computer app" ? 0 : 5) },
  });
});

afterEach(() => vi.useRealTimers());

const handlers = () => ({ signedIn: vi.fn(), ended: vi.fn() });

describe("signing in through the bot", () => {
  it("links to the bot with the challenge and shows the code the bot will show", async () => {
    const signIn = await bot.begin(BOT);
    const challenge = await loginChallenge(signIn.secret);
    expect(readSignInStartPayload(new URL(signIn.href).searchParams.get("start") ?? "")).toEqual({
      challenge,
      from: "page",
    });
    expect(signIn.code).toBe(loginCode(challenge));
    expect(signIn.href).not.toContain(signIn.secret);
  });

  it("goes from an installed phone app straight to Telegram, with no browser in between", async () => {
    where = "phone app";
    const signIn = await bot.begin(BOT);
    const url = new URL(signIn.href);
    expect(`${url.protocol}//${url.host}`).toBe("tg://resolve");
    expect(url.searchParams.get("domain")).toBe("bot");
    expect(readSignInStartPayload(url.searchParams.get("start") ?? "")?.from).toBe("app");
    expect(signIn.webHref).toMatch(/^https:\/\/t\.me\/bot\?start=signapp_/);
  });

  it("keeps the web address in an app installed on a computer, where Telegram may be a browser tab", async () => {
    where = "computer app";
    expect((await bot.begin(BOT)).href).toMatch(/^https:\/\/t\.me\/bot\?start=signapp_/);
  });

  it("signs in once after the yes, riding out a lost connection", async () => {
    claim
      .mockResolvedValueOnce({ me: null })
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValue({ me: ME });
    const on = handlers();
    bot.poll("s", Date.now(), on);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(on.signedIn).toHaveBeenCalledExactlyOnceWith(ME);
    expect(claim).toHaveBeenCalledTimes(3);
    expect(await bot.saved(BOT, Date.now())).toBeNull();
  });

  it("asks at once when the learner comes back from Telegram, and not while the page is hidden", async () => {
    here = false;
    claim.mockResolvedValue({ me: ME });
    const on = handlers();
    bot.poll("s", Date.now(), on);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(claim).not.toHaveBeenCalled();
    here = true;
    look(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(on.signedIn).toHaveBeenCalledOnce();
  });

  it("picks the same sign-in up after the app was restarted, until the wait is over", async () => {
    const signIn = await bot.begin(BOT);
    const since = Date.now();
    claim.mockResolvedValue({ me: null });
    bot.poll(signIn.secret, since, handlers())();
    expect(await bot.saved(BOT, since + 1000)).toEqual({ signIn, since });
    expect(await bot.saved(BOT, since + WAIT_MS)).toBeNull();
  });

  it("stops when nobody answers and when the account is refused", async () => {
    const silent = handlers();
    claim.mockResolvedValue({ me: null });
    bot.poll("s", Date.now(), silent);
    await vi.advanceTimersByTimeAsync(WAIT_MS + 5000);
    expect(silent.ended).toHaveBeenCalledExactlyOnceWith("expired");

    const refused = handlers();
    claim.mockRejectedValue(new ApiError(401, {}));
    bot.poll("s", Date.now(), refused);
    await vi.advanceTimersByTimeAsync(5000);
    expect(refused.ended).toHaveBeenCalledExactlyOnceWith("refused");
  });
});
