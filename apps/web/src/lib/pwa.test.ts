import { describe, expect, it } from "vitest";
import { installMethod, isAppleMobile, launchTarget, sharedText } from "./pwa";

describe("installMethod", () => {
  it("offers nothing once the app is already installed", () => {
    expect(installMethod({ standalone: true, hasPrompt: true, appleMobile: false })).toBe("none");
  });

  it("uses the browser's own install window when it offers one", () => {
    expect(installMethod({ standalone: false, hasPrompt: true, appleMobile: false })).toBe("prompt");
  });

  it("explains Share → Add to Home Screen on an iPhone or iPad, which has no install window", () => {
    expect(installMethod({ standalone: false, hasPrompt: false, appleMobile: true })).toBe("ios");
  });

  it("stays quiet in a browser that cannot install", () => {
    expect(installMethod({ standalone: false, hasPrompt: false, appleMobile: false })).toBe("none");
  });
});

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

describe("launchTarget", () => {
  const start = "https://app.test/translate/";

  it("keeps the learner where they were when they tap the app icon again", () => {
    expect(launchTarget(start, "https://app.test/review/?entry=5", start)).toBeNull();
  });

  it("opens the page of a shortcut chosen on the icon", () => {
    expect(launchTarget("https://app.test/review/", "https://app.test/dictionary/", start)).toBe(
      "https://app.test/review/",
    );
  });

  it("translates a word shared from another app", () => {
    expect(launchTarget("https://app.test/translate/?q=hola", start, start)).toBe("https://app.test/translate/?q=hola");
  });

  it("does nothing when the window already shows that page", () => {
    expect(launchTarget("https://app.test/review", "https://app.test/review/", start)).toBeNull();
  });
});
