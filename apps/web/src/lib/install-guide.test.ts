import { describe, expect, it } from "vitest";
import { type Device, guideKind, guideSteps, offerAfter, shouldOfferGuide } from "./install-guide";

const UA = {
  iphoneSafari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  iphoneChrome:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  iphoneFirefox:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15",
  iphoneInstagram:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0.30.109",
  ipad: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
  macSafari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  macOldSafari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Safari/605.1.15",
  macChrome:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  windowsEdge:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  windowsFirefox: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
  windowsOpera:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 OPR/115.0.0.0",
  androidChrome:
    "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  androidSamsung:
    "Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36",
  androidFirefox: "Mozilla/5.0 (Android 15; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0",
  androidWebView:
    "Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36",
};

const device = (userAgent: string, extra: Partial<Device> = {}): Device => ({
  userAgent,
  maxTouchPoints: /iPhone|Android/.test(userAgent) ? 5 : 0,
  standalone: false,
  hasPrompt: false,
  inAppBridge: false,
  ...extra,
});

describe("guideKind", () => {
  it("has nothing to explain inside the installed app", () => {
    expect(guideKind(device(UA.iphoneSafari, { standalone: true }))).toBe("none");
    expect(guideKind(device(UA.androidChrome, { standalone: true, hasPrompt: true }))).toBe("none");
  });

  it("uses the browser's own one-tap install whenever it offers one", () => {
    expect(guideKind(device(UA.androidChrome, { hasPrompt: true }))).toBe("prompt");
    expect(guideKind(device(UA.windowsOpera, { hasPrompt: true }))).toBe("prompt");
  });

  it("walks Safari on an iPhone through Share and Add to Home Screen", () => {
    expect(guideKind(device(UA.iphoneSafari))).toBe("ios-safari");
  });

  it("treats an iPad, which calls itself a Mac, as an iPhone", () => {
    expect(guideKind(device(UA.ipad, { maxTouchPoints: 5 }))).toBe("ios-safari");
  });

  it("points Chrome and Firefox on an iPhone at their own Share button", () => {
    expect(guideKind(device(UA.iphoneChrome))).toBe("ios-browser");
    expect(guideKind(device(UA.iphoneFirefox))).toBe("ios-browser");
  });

  it("sends a learner inside Telegram or Instagram out to a real browser first", () => {
    expect(guideKind(device(UA.iphoneSafari, { inAppBridge: true }))).toBe("in-app");
    expect(guideKind(device(UA.iphoneInstagram))).toBe("in-app");
    expect(guideKind(device(UA.androidWebView))).toBe("in-app");
  });

  it("knows each Android browser's own menu", () => {
    expect(guideKind(device(UA.androidChrome))).toBe("android-chrome");
    expect(guideKind(device(UA.androidSamsung))).toBe("android-samsung");
    expect(guideKind(device(UA.androidFirefox))).toBe("android-firefox");
  });

  it("knows each desktop browser's own menu", () => {
    expect(guideKind(device(UA.macChrome))).toBe("desktop-chrome");
    expect(guideKind(device(UA.windowsEdge))).toBe("desktop-edge");
    expect(guideKind(device(UA.macSafari))).toBe("mac-safari");
  });

  it("suggests another browser where this one cannot add a site as an app", () => {
    expect(guideKind(device(UA.windowsFirefox))).toBe("unsupported");
    expect(guideKind(device(UA.windowsOpera))).toBe("unsupported");
    // Add to Dock arrived in Safari 17.
    expect(guideKind(device(UA.macOldSafari))).toBe("unsupported");
  });
});

describe("guideSteps", () => {
  it("gives every kind but 'none' at least one step, each with an icon and a text", () => {
    const kinds = [
      "prompt",
      "ios-safari",
      "ios-browser",
      "mac-safari",
      "android-chrome",
      "android-samsung",
      "android-firefox",
      "desktop-chrome",
      "desktop-edge",
      "in-app",
      "unsupported",
    ] as const;
    for (const kind of kinds) {
      const steps = guideSteps(kind);
      expect(steps.length).toBeGreaterThan(0);
      for (const step of steps) expect(step.text).toMatch(/^web\.install\./);
    }
    expect(guideSteps("none")).toEqual([]);
  });

  it("ends a menu walk-through with the confirmation the browser asks for", () => {
    expect(guideSteps("ios-safari").map((step) => step.text)).toEqual([
      "web.install.iosShare",
      "web.install.iosAdd",
      "web.install.confirmAdd",
    ]);
  });
});

describe("shouldOfferGuide", () => {
  const now = Date.UTC(2026, 11, 13);
  const base = { kind: "ios-safari" as const, onboarding: false, offer: {}, now };

  it("opens by itself on a visit where installing is possible", () => {
    expect(shouldOfferGuide(base)).toBe(true);
    expect(shouldOfferGuide({ ...base, kind: "prompt" })).toBe(true);
    expect(shouldOfferGuide({ ...base, kind: "in-app" })).toBe(true);
  });

  it("never interrupts the first steps of a brand-new learner", () => {
    expect(shouldOfferGuide({ ...base, onboarding: true })).toBe(false);
  });

  it("waits out a 'Not now' and gives up for good after 'Don't show again'", () => {
    expect(shouldOfferGuide({ ...base, offer: { snoozedUntil: now + 1 } })).toBe(false);
    expect(shouldOfferGuide({ ...base, offer: { snoozedUntil: now } })).toBe(true);
    expect(shouldOfferGuide({ ...base, offer: { never: true } })).toBe(false);
  });

  it("stays quiet in Chromium without its install offer: the app is most likely installed already", () => {
    expect(shouldOfferGuide({ ...base, kind: "android-chrome" })).toBe(false);
    expect(shouldOfferGuide({ ...base, kind: "desktop-chrome" })).toBe(false);
    expect(shouldOfferGuide({ ...base, kind: "desktop-edge" })).toBe(false);
  });

  it("does not open just to say the browser cannot install", () => {
    expect(shouldOfferGuide({ ...base, kind: "unsupported" })).toBe(false);
    expect(shouldOfferGuide({ ...base, kind: "none" })).toBe(false);
  });
});

describe("offerAfter", () => {
  const now = Date.UTC(2026, 11, 13);

  it("asks again a week after 'Not now'", () => {
    expect(offerAfter("later", now)).toEqual({ snoozedUntil: now + 7 * 24 * 60 * 60 * 1000 });
  });

  it("stops asking once the learner finished the guide or declined for good", () => {
    expect(offerAfter("done", now)).toEqual({ never: true });
    expect(offerAfter("never", now)).toEqual({ never: true });
  });
});
