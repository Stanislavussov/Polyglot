import type { TranslateOutput } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { signAudioToken, verifyAudioToken } from "./audio-token.js";
import { signSaveToken, verifySaveToken } from "./save-token.js";

const SECRET = "test-secret-test-secret-test-secret";
const payload = { userId: 7, lang: "cs", text: "ahoj" };
const DAY = 24 * 60 * 60 * 1000;

describe("audio token", () => {
  it("round-trips the speaker's language and text for a week", () => {
    expect(verifyAudioToken(SECRET, signAudioToken(SECRET, payload, 1000), 1000 + 6 * DAY)).toEqual(payload);
    expect(verifyAudioToken(SECRET, signAudioToken(SECRET, payload, 1000), 1000 + 8 * DAY)).toBeNull();
  });

  it("refuses a tampered or foreign-key token", () => {
    const token = signAudioToken(SECRET, payload, 1000);
    const [, mac] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ ...payload, text: "anything", expiresAt: 9e15 })).toString("base64url");

    expect(verifyAudioToken(SECRET, `${forged}.${mac}`, 2000)).toBeNull();
    expect(verifyAudioToken(`${SECRET}x`, token, 2000)).toBeNull();
  });

  it("never passes as a save token, nor a save token as an audio one", () => {
    const save = signSaveToken(
      SECRET,
      { userId: 7, inputType: "word", output: { original: "x" } as TranslateOutput },
      1000,
    );

    expect(verifySaveToken(SECRET, signAudioToken(SECRET, payload, 1000), 2000)).toBeNull();
    expect(verifyAudioToken(SECRET, save, 2000)).toBeNull();
  });
});
