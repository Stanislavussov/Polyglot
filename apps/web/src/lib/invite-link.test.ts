import { newWordToken } from "@polyglot/core/word-link";
import { describe, expect, it } from "vitest";
import { emailShareLink, inviteLink, inviteTokenIn, telegramShareLink } from "./invite-link";
import { loginUrl, welcomeUrl } from "./return-path";

const TOKEN = "Ab-_5678901234567890zZ"; // as long as web-api makes them
const LINK = inviteLink("https://site.test", TOKEN);
const WORD_PATH = inviteLink("", newWordToken(TOKEN));
const PATH = LINK.slice("https://site.test".length);

describe("invite link", () => {
  it("carries the token, on the friends page only", () => {
    expect(inviteTokenIn(PATH)).toBe(TOKEN);
    expect(inviteTokenIn("/friends/")).toBeNull();
    expect(inviteTokenIn(`/monster/?invite=${TOKEN}`)).toBeNull();
  });

  it.each([PATH, WORD_PATH])("survives signing in and the first steps: %s", (path) => {
    const url = new URL(path, "https://site.test");
    for (const next of [loginUrl(url.pathname, url.search), welcomeUrl(url.pathname, url.search)]) {
      expect(new URL(next, url).searchParams.get("next")).toBe(path);
    }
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
