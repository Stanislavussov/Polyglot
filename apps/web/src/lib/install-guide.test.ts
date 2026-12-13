import { describe, expect, it } from "vitest";
import { type Device, GUIDE_KINDS, guideKind, guideSteps, offerAfter, shouldOfferGuide } from "./install-guide";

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
  iphoneEdge:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) EdgiOS/131.0.2903.68 Version/18.0 Mobile/15E148 Safari/604.1",
  iphoneYandex:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 YaBrowser/24.12.0.1000.10 Mobile/15E148 Safari/604.1",
  iphoneDuckDuckGo:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1 Ddg/18.0",
  iphoneOldChrome:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 16_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/112.0.5615.46 Mobile/15E148 Safari/604.1",
  ipadChrome:
    "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  macYandex:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 YaBrowser/24.12.0.0 Safari/537.36",
  macFirefox: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.7; rv:133.0) Gecko/20100101 Firefox/133.0",
  linuxChrome: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  chromebook:
    "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  androidEdge:
    "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 EdgA/131.0.2903.70",
  androidOpera:
    "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 OPR/86.0.4524.80",
  androidYandex:
    "Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.6723.117 YaBrowser/24.12.1.95.00 SA/3 Mobile Safari/537.36",
  androidMi:
    "Mozilla/5.0 (Linux; U; Android 13; ru-ru; 2201117TY Build/TKQ1.221114.001) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/112.0.5615.136 Mobile Safari/537.36 XiaoMi/MiuiBrowser/14.10.1-gn",
  androidHuawei:
    "Mozilla/5.0 (Linux; Android 12; NOH-NX9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.5735.196 HuaweiBrowser/15.0.4.312 Mobile Safari/537.36",
  androidVk:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 VKAndroidApp/8.100-17000",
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

  it("walks Chrome, Edge and Firefox on an iPhone or iPad through their own buttons", () => {
    expect(guideKind(device(UA.iphoneChrome))).toBe("ios-chrome");
    expect(guideKind(device(UA.ipadChrome, { maxTouchPoints: 5 }))).toBe("ios-chrome");
    expect(guideKind(device(UA.iphoneEdge))).toBe("ios-edge");
    expect(guideKind(device(UA.iphoneFirefox))).toBe("ios-firefox");
  });

  it("gives any other iPhone browser the general Share steps, with Safari as the way out", () => {
    expect(guideKind(device(UA.iphoneYandex))).toBe("ios-browser");
    expect(guideKind(device(UA.iphoneDuckDuckGo))).toBe("ios-browser");
  });

  it("sends a browser other than Safari to Safari before iOS 16.4, when only Safari could add to the Home Screen", () => {
    expect(guideKind(device(UA.iphoneOldChrome))).toBe("ios-old");
  });

  it("sends a learner inside Telegram or Instagram out to a real browser first", () => {
    expect(guideKind(device(UA.iphoneSafari, { inAppBridge: true }))).toBe("in-app");
    expect(guideKind(device(UA.iphoneInstagram))).toBe("in-app");
    expect(guideKind(device(UA.androidWebView))).toBe("in-app");
    expect(guideKind(device(UA.androidVk))).toBe("in-app");
  });

  it("knows each Android browser's own menu", () => {
    expect(guideKind(device(UA.androidChrome))).toBe("android-chrome");
    expect(guideKind(device(UA.androidSamsung))).toBe("android-samsung");
    expect(guideKind(device(UA.androidFirefox))).toBe("android-firefox");
    expect(guideKind(device(UA.androidEdge))).toBe("android-edge");
    expect(guideKind(device(UA.androidOpera))).toBe("android-opera");
    expect(guideKind(device(UA.androidYandex))).toBe("android-yandex");
  });

  it("gives phone makers' own browsers the general steps, with Chrome as the way out", () => {
    expect(guideKind(device(UA.androidMi))).toBe("android-other");
    expect(guideKind(device(UA.androidHuawei))).toBe("android-other");
  });

  it("knows each desktop browser's own menu", () => {
    expect(guideKind(device(UA.macChrome))).toBe("desktop-chrome");
    expect(guideKind(device(UA.windowsEdge))).toBe("desktop-edge");
    expect(guideKind(device(UA.macSafari))).toBe("mac-safari");
    expect(guideKind(device(UA.linuxChrome))).toBe("desktop-chrome");
    expect(guideKind(device(UA.chromebook))).toBe("desktop-chrome");
  });

  it("gives Yandex Browser on a computer the general steps, with Chrome or Edge as the way out", () => {
    expect(guideKind(device(UA.macYandex))).toBe("desktop-other");
  });

  it("suggests another browser where this one cannot add a site as an app", () => {
    expect(guideKind(device(UA.windowsFirefox))).toBe("unsupported");
    expect(guideKind(device(UA.macFirefox))).toBe("unsupported");
    expect(guideKind(device(UA.windowsOpera))).toBe("unsupported");
    // Add to Dock arrived in Safari 17.
    expect(guideKind(device(UA.macOldSafari))).toBe("mac-safari-old");
  });
});

describe("guideSteps", () => {
  it("gives every kind but 'none' at least one step, each with an icon and a text", () => {
    for (const kind of GUIDE_KINDS.filter((kind) => kind !== "none")) {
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

  it("offers itself in every browser that never says whether the app is installed", () => {
    for (const kind of ["ios-chrome", "ios-edge", "ios-firefox", "ios-browser", "ios-old", "android-other"] as const) {
      expect(shouldOfferGuide({ ...base, kind })).toBe(true);
    }
  });

  it("stays quiet in Chromium without its install offer: the app is most likely installed already", () => {
    expect(shouldOfferGuide({ ...base, kind: "android-chrome" })).toBe(false);
    expect(shouldOfferGuide({ ...base, kind: "android-edge" })).toBe(false);
    expect(shouldOfferGuide({ ...base, kind: "desktop-other" })).toBe(false);
    expect(shouldOfferGuide({ ...base, kind: "desktop-chrome" })).toBe(false);
    expect(shouldOfferGuide({ ...base, kind: "desktop-edge" })).toBe(false);
  });

  it("does not open just to say the browser cannot install", () => {
    expect(shouldOfferGuide({ ...base, kind: "unsupported" })).toBe(false);
    expect(shouldOfferGuide({ ...base, kind: "mac-safari-old" })).toBe(false);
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
