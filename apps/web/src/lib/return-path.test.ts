import { readLoginStartPayload } from "@polyglot/core/login-link";
import { describe, expect, it } from "vitest";
import { botLoginLink, loginUrl, returnPath, welcomeUrl } from "./return-path";

describe("returning to the page a lost session interrupted", () => {
  it("sends the learner to the login with the page they were on", () => {
    expect(loginUrl("/dictionary/", "?page=2")).toBe("/login/?next=%2Fdictionary%2F%3Fpage%3D2");
  });

  it("brings them back to that page after signing in", () => {
    expect(returnPath("?next=%2Fdictionary%2F%3Fpage%3D2")).toBe("/dictionary/?page=2");
  });

  it.each([
    "",
    "?next=https%3A%2F%2Fevil.test%2F",
    "?next=%2F%2Fevil.test",
    "?next=%2Flogin%2F",
    "?next=javascript%3Aalert(1)",
  ])("lands on Translate for anything but a page of this site (%s)", (search) => {
    expect(returnPath(search)).toBe("/translate/");
  });

  it("keeps a page opened with a code in mind through the first steps, and only such a page", () => {
    expect(welcomeUrl("/promo/", "?code=SPRING")).toBe("/welcome/?next=%2Fpromo%2F%3Fcode%3DSPRING");
    expect(returnPath("?next=%2Fpromo%2F%3Fcode%3DSPRING")).toBe("/promo/?code=SPRING");
    expect(welcomeUrl("/translate/", "")).toBe("/welcome/");
  });
});

describe("signing in through the bot", () => {
  it("puts the page the learner was on into the bot link", () => {
    const link = botLoginLink("https://t.me/bot?start=login", "?next=%2Flearn%2Fsnake%2F");
    expect(link).toBe("https://t.me/bot?start=login_L2xlYXJuL3NuYWtlLw");
  });

  it("keeps the longest promo code within what Telegram lets through", () => {
    const link = new URL(
      botLoginLink("https://t.me/bot", `?next=${encodeURIComponent(`/promo/?code=${"A".repeat(30)}`)}`),
    );
    expect(readLoginStartPayload(link.searchParams.get("start") ?? "")?.path).toBe(`/promo/?code=${"A".repeat(30)}`);
  });
});
