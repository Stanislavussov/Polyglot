/**
 * Spec: a connect code works only with the verifier behind its challenge and only for two
 * minutes; a token works until it is altered; neither passes for the other.
 */
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { readExtensionToken, redeemConnectCode, signConnectCode, signExtensionToken } from "./extension-token.js";

const SECRET = "extension-secret-extension-secret-01";
const verifier = "v".repeat(43);
const challenge = createHash("sha256").update(verifier).digest("base64url");

describe("connect code", () => {
  const code = signConnectCode(SECRET, 7, challenge, 1_000);
  it("opens with its verifier", () => expect(redeemConnectCode(SECRET, code, verifier, 1_000)).toBe(7));
  it("refuses another verifier", () => expect(redeemConnectCode(SECRET, code, "x".repeat(43), 1_000)).toBeNull());
  it("expires", () => expect(redeemConnectCode(SECRET, code, verifier, 1_000 + 120_001)).toBeNull());
  it("refuses a changed learner", () =>
    expect(redeemConnectCode(SECRET, code.replace(/^7/, "8"), verifier, 1_000)).toBeNull());
});

describe("extension token", () => {
  const token = signExtensionToken(SECRET, { connectionId: 3, userId: 7 });
  it("round-trips", () =>
    expect(readExtensionToken(SECRET, `Bearer ${token}`)).toEqual({ connectionId: 3, userId: 7 }));
  it.each([
    undefined,
    "",
    "Bearer ",
    "Bearer a.b.c",
    `Basic ${token}`,
    `Bearer 4${token.slice(1)}`,
  ])("refuses %s", (header) => expect(readExtensionToken(SECRET, header)).toBeNull());
  it("does not accept a connect code", () =>
    expect(readExtensionToken(SECRET, `Bearer ${signConnectCode(SECRET, 7, challenge)}`)).toBeNull());
});
