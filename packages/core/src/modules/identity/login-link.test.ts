import { describe, expect, it } from "vitest";
import { loginStartPayload, readLoginStartPayload } from "./login-link.js";

describe("the page a sign-in through the bot returns to", () => {
  it.each([
    "/learn/talk/?session=7d3b9fa0-0000-49f1-a2fc-007b2c95d201",
    "/learn/lesson/?session=ffffffff-2f2f-4a5c-8000-00000000000a",
    "/dictionary/?q=%C4%8D&page=2",
    "/learn/snake/",
  ])("carries %s", (path) => {
    const payload = loginStartPayload(path);
    expect(payload).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    expect(readLoginStartPayload(payload)).toEqual({ path });
  });

  it("keeps the page and drops its query when the address does not fit Telegram's limit", () => {
    const payload = loginStartPayload(`/translate/?text=${"a".repeat(80)}`);
    expect(readLoginStartPayload(payload)).toEqual({ path: "/translate/" });
  });

  it.each([
    null,
    "",
    "//evil.test",
    "/\\evil.test",
    "https://evil.test",
    `/${"a".repeat(80)}`,
  ])("signs in without a page for %s", (path) => {
    expect(loginStartPayload(path)).toBe("login");
  });

  it.each(["https://evil.test", "//evil.test", "/\\evil.test"])("never hands back another site (%s)", (path) => {
    expect(readLoginStartPayload(`login_${btoa(path).replace(/=+$/, "")}`)).toEqual({ path: null });
  });

  it("still signs in when the page is unreadable, and leaves other links alone", () => {
    expect(readLoginStartPayload("login_%%%")).toEqual({ path: null });
    expect(readLoginStartPayload("plan")).toBeNull();
    expect(readLoginStartPayload("")).toBeNull();
  });
});
