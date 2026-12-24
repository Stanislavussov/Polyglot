import { readLoginStartPayload } from "@polyglot/core/login-link";
import { describe, expect, it } from "vitest";
import { emailShareLink, inviteLink, inviteTokenIn, telegramShareLink } from "./invite-link";
import { botLoginLink, loginUrl, welcomeUrl } from "./return-path";

const TOKEN = "Ab-_5678901234567890zZ"; // as long as web-api makes them
const LINK = inviteLink("https://site.test", TOKEN);
const PATH = LINK.slice("https://site.test".length);

describe("invite link", () => {
  it("carries the token, on the friends page only", () => {
    expect(inviteTokenIn(PATH)).toBe(TOKEN);
    expect(inviteTokenIn("/friends/")).toBeNull();
    expect(inviteTokenIn(`/monster/?invite=${TOKEN}`)).toBeNull();
  });

  it("survives signing in and the first steps, through the bot too", () => {
    const url = new URL(PATH, "https://site.test");
    for (const next of [loginUrl(url.pathname, url.search), welcomeUrl(url.pathname, url.search)]) {
      expect(new URL(next, url).searchParams.get("next")).toBe(PATH);
    }
    const bot = botLoginLink("https://t.me/bot?start=login", new URL(loginUrl(url.pathname, url.search), url).search);
    expect(readLoginStartPayload(new URL(bot).searchParams.get("start") ?? "")).toEqual({ path: PATH });
  });

  it("goes to Telegram and email whole, with the message beside it", () => {
    const telegram = new URL(telegramShareLink(LINK, "Учим & делимся"));
    expect(telegram.searchParams.get("url")).toBe(LINK);
    expect(telegram.searchParams.get("text")).toBe("Учим & делимся");
    const email = emailShareLink(LINK, "Учим & делимся");
    expect(decodeURIComponent(email)).toContain(LINK);
    expect(email).not.toContain(" ");
  });
});
