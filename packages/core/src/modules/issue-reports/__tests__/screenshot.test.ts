import { describe, expect, it } from "vitest";
import { checkScreenshot, ISSUE_SCREENSHOT_MAX_BYTES } from "../screenshot.js";

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const WEBP = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);

describe("checkScreenshot", () => {
  it("accepts a PNG, JPEG or WebP picture and names its type from its bytes", () => {
    expect(checkScreenshot(PNG)).toEqual({ ok: true, mime: "image/png" });
    expect(checkScreenshot(JPEG)).toEqual({ ok: true, mime: "image/jpeg" });
    expect(checkScreenshot(WEBP)).toEqual({ ok: true, mime: "image/webp" });
  });

  it("refuses a file that only claims to be a picture, so nothing else is stored and later served to an admin", () => {
    const html = new TextEncoder().encode("<svg onload=alert(1)>");
    expect(checkScreenshot(html)).toEqual({ ok: false, reason: "not_an_image" });
    // A RIFF container that is not WebP (a WAV file) is not a picture either.
    const wav = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]);
    expect(checkScreenshot(wav)).toEqual({ ok: false, reason: "not_an_image" });
    expect(checkScreenshot(new Uint8Array())).toEqual({ ok: false, reason: "not_an_image" });
  });

  it("refuses a picture over the size limit", () => {
    const big = new Uint8Array(ISSUE_SCREENSHOT_MAX_BYTES + 1);
    big.set(PNG);
    expect(checkScreenshot(big)).toEqual({ ok: false, reason: "too_large" });
    const atLimit = new Uint8Array(ISSUE_SCREENSHOT_MAX_BYTES);
    atLimit.set(PNG);
    expect(checkScreenshot(atLimit)).toEqual({ ok: true, mime: "image/png" });
  });
});
