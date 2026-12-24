import { describe, expect, it } from "vitest";
import { loginChallenge, loginCode, newLoginSecret, readSignInStartPayload, signInStartPayload } from "./login-link.js";

describe("the link that signs a page in through the bot", () => {
  it("fits Telegram's start parameter and gives the bot the challenge, never the secret", async () => {
    const secret = newLoginSecret();
    const challenge = await loginChallenge(secret);
    const payload = signInStartPayload(challenge);

    expect(payload).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    expect(payload).not.toContain(secret);
    expect(readSignInStartPayload(payload)).toBe(challenge);
  });

  it("shows the same four digits for the same sign-in", async () => {
    const challenge = await loginChallenge("one");
    expect(loginCode(challenge)).toMatch(/^\d{4}$/);
    expect(loginCode(challenge)).toBe(loginCode(await loginChallenge("one")));
    expect(loginCode(challenge)).not.toBe(loginCode(await loginChallenge("two")));
  });

  it.each([
    "",
    "plan",
    "login",
    "signin_",
    "signin_short",
    `signin_${"a".repeat(42)}!`,
  ])("leaves %s alone", (payload) => {
    expect(readSignInStartPayload(payload)).toBeNull();
  });
});
