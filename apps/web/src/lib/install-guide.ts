import { isAppleMobile } from "./pwa";

/** Which walk-through fits this browser on this device. */
export type GuideKind =
  | "prompt"
  | "ios-safari"
  | "ios-browser"
  | "mac-safari"
  | "android-chrome"
  | "android-samsung"
  | "android-firefox"
  | "desktop-chrome"
  | "desktop-edge"
  | "in-app"
  | "unsupported"
  | "none";

export interface Device {
  userAgent: string;
  maxTouchPoints: number;
  standalone: boolean;
  /** The browser handed us its own install window (beforeinstallprompt). */
  hasPrompt: boolean;
  /** Telegram's in-app browser shows no trace in its user agent, only its bridge on window. */
  inAppBridge: boolean;
}

// In-app browsers cannot install anything: Instagram, Facebook, Messenger, LINE, X, WeChat, TikTok, Snapchat,
// and any Android WebView ("; wv)").
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|\bLine\/|Twitter|MicroMessenger|TikTok|musical_ly|Bytedance|Snapchat|; wv\)/;
const IOS_OTHER_BROWSER = /CriOS|FxiOS|EdgiOS|OPiOS|YaBrowser|GSA\//;
// Add to Dock arrived in Safari 17 (macOS Sonoma).
const MAC_SAFARI_MIN = 17;

export function guideKind(device: Device): GuideKind {
  const ua = device.userAgent;
  if (device.standalone) return "none";
  if (device.inAppBridge || IN_APP.test(ua)) return "in-app";
  if (device.hasPrompt) return "prompt";
  if (isAppleMobile(ua, device.maxTouchPoints)) return IOS_OTHER_BROWSER.test(ua) ? "ios-browser" : "ios-safari";
  if (/Android/.test(ua)) {
    if (/SamsungBrowser/.test(ua)) return "android-samsung";
    if (/Firefox/.test(ua)) return "android-firefox";
    return "android-chrome";
  }
  if (/Edg\//.test(ua)) return "desktop-edge";
  if (/Firefox|OPR\/|YaBrowser/.test(ua)) return "unsupported";
  if (/Chrome\//.test(ua)) return "desktop-chrome";
  const safari = /Macintosh/.test(ua) ? /Version\/(\d+)[\d.]* Safari/.exec(ua) : null;
  if (safari && Number(safari[1]) >= MAC_SAFARI_MIN) return "mac-safari";
  return "unsupported";
}

export type GuideIcon =
  | "download"
  | "share"
  | "dots"
  | "dots-row"
  | "lines"
  | "plus"
  | "check"
  | "menu-bar"
  | "open"
  | "browser";

export interface GuideStep {
  icon: GuideIcon;
  /** Message key. */
  text: string;
}

const step = (icon: GuideIcon, key: string): GuideStep => ({ icon, text: `web.install.${key}` });

const STEPS: Record<GuideKind, GuideStep[]> = {
  prompt: [step("download", "prompt")],
  "ios-safari": [step("share", "iosShare"), step("plus", "iosAdd"), step("check", "confirmAdd")],
  "ios-browser": [step("share", "iosBrowserShare"), step("plus", "iosAdd"), step("check", "confirmAdd")],
  "mac-safari": [step("menu-bar", "macFile"), step("plus", "macAdd"), step("check", "macConfirm")],
  "android-chrome": [step("dots", "androidMenu"), step("plus", "androidAdd"), step("check", "confirmInstall")],
  "android-samsung": [step("lines", "samsungMenu"), step("plus", "samsungAdd"), step("check", "confirmAdd")],
  "android-firefox": [step("dots", "androidMenu"), step("plus", "firefoxAdd"), step("check", "confirmAdd")],
  "desktop-chrome": [step("dots", "desktopMenu"), step("plus", "chromeAdd"), step("check", "desktopConfirm")],
  "desktop-edge": [step("dots-row", "desktopMenu"), step("plus", "edgeAdd"), step("check", "desktopConfirm")],
  "in-app": [step("dots", "inAppMenu"), step("open", "inAppOpen"), step("browser", "inAppNext")],
  unsupported: [step("browser", "unsupported")],
  none: [],
};

export function guideSteps(kind: GuideKind): GuideStep[] {
  return STEPS[kind];
}

export interface GuideOffer {
  snoozedUntil?: number;
  never?: boolean;
}

// Chromium without its install offer most likely has the app installed already, and "unsupported" would only
// open to say no: neither opens by itself. Safari, Firefox and in-app browsers never tell, so they are asked.
const OFFERED_UNPROMPTED: ReadonlySet<GuideKind> = new Set([
  "prompt",
  "ios-safari",
  "ios-browser",
  "mac-safari",
  "android-samsung",
  "android-firefox",
  "in-app",
]);

export function shouldOfferGuide(input: {
  kind: GuideKind;
  onboarding: boolean;
  offer: GuideOffer;
  now: number;
}): boolean {
  if (input.onboarding || input.offer.never || !OFFERED_UNPROMPTED.has(input.kind)) return false;
  return input.now >= (input.offer.snoozedUntil ?? 0);
}

const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

/** How the guide was closed: "Not now" (or the cross), "Don't show again", or walked to the end. */
export type GuideExit = "later" | "never" | "done";

export function offerAfter(exit: GuideExit, now: number): GuideOffer {
  return exit === "later" ? { snoozedUntil: now + SNOOZE_MS } : { never: true };
}
