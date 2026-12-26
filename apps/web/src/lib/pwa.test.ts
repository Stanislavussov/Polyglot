import { describe, expect, it } from "vitest";
import { isAppleMobile, sharedText } from "./pwa";

describe("isAppleMobile", () => {
  it("recognises an iPhone", () => {
    expect(isAppleMobile("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5)).toBe(true);
  });

  it("recognises an iPad, which calls itself a Mac but has a touch screen", () => {
    expect(isAppleMobile("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe(true);
  });

  it("leaves a real Mac and Android alone", () => {
    expect(isAppleMobile("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0)).toBe(false);
    expect(isAppleMobile("Mozilla/5.0 (Linux; Android 15; Pixel 9)", 5)).toBe(false);
  });
});

describe("sharedText", () => {
  it("takes the word shared from another app", () => {
    expect(sharedText(new URLSearchParams("q=serendipity"))).toBe("serendipity");
  });

  it("drops the link a browser appends to shared text", () => {
    expect(sharedText(new URLSearchParams({ q: "carpe diem https://example.com/a" }))).toBe("carpe diem");
  });

  it("falls back to the page title when only a link was shared", () => {
    expect(sharedText(new URLSearchParams({ title: "Schadenfreude", url: "https://example.com" }))).toBe(
      "Schadenfreude",
    );
  });

  it("has nothing to translate when only a link arrives", () => {
    expect(sharedText(new URLSearchParams({ url: "https://example.com" }))).toBeNull();
    expect(sharedText(new URLSearchParams({ q: "https://example.com" }))).toBeNull();
  });
});
