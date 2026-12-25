import { isAppleMobile } from "./pwa";

/** Which walk-through fits this browser on this device. */
export const GUIDE_KINDS = [
  "prompt",
  "ios-safari",
  "ios-chrome",
  "ios-edge",
  "ios-firefox",
  "ios-browser",
  "ios-old",
  "mac-safari",
  "mac-safari-old",
  "android-chrome",
  "android-samsung",
  "android-firefox",
  "android-edge",
  "android-opera",
  "android-yandex",
  "android-other",
  "desktop-chrome",
  "desktop-edge",
  "desktop-other",
  "in-app",
  "unsupported",
  "none",
] as const;

export type GuideKind = (typeof GUIDE_KINDS)[number];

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
// VK, LinkedIn, Pinterest, KakaoTalk, and any Android WebView ("; wv)").
const IN_APP =
  /Instagram|FBAN|FBAV|FB_IAB|\bLine\/|Twitter|MicroMessenger|TikTok|musical_ly|Bytedance|Snapchat|VKAndroidApp|vkclient|LinkedInApp|Pinterest|KAKAOTALK|; wv\)/;
// Before iOS 16.4 only Safari could add a site to the Home Screen; other browsers' Share sheets lacked the item.
const IOS_OTHER_BROWSERS_SINCE = [16, 4];
// Add to Dock arrived in Safari 17 (macOS Sonoma).
const MAC_SAFARI_MIN = 17;
// Phone makers' and other Chromium browsers with menus of their own: steps that name no button, Chrome as the way out.
const ANDROID_OTHER =
  /MiuiBrowser|XiaoMi|HuaweiBrowser|HeyTapBrowser|OppoBrowser|VivoBrowser|UCBrowser|DuckDuckGo|Ddg\/|Silk\//;

function iosBefore(ua: string, [major, minor]: number[]): boolean {
  // iPadOS in desktop mode sends no version: it is recent enough to have that mode at all.
  const version = /OS (\d+)_(\d+)/.exec(ua);
  if (!version) return false;
  const [have, haveMinor] = [Number(version[1]), Number(version[2])];
  return have < (major ?? 0) || (have === major && haveMinor < (minor ?? 0));
}

function iosKind(ua: string): GuideKind {
  const browser: GuideKind | null = /CriOS/.test(ua)
    ? "ios-chrome"
    : /EdgiOS/.test(ua)
      ? "ios-edge"
      : /FxiOS/.test(ua)
        ? "ios-firefox"
        : /OPiOS|OPT\/|YaBrowser|GSA\/|DuckDuckGo|Ddg\//.test(ua)
          ? "ios-browser"
          : null;
  if (!browser) return "ios-safari";
  return iosBefore(ua, IOS_OTHER_BROWSERS_SINCE) ? "ios-old" : browser;
}

function androidKind(ua: string): GuideKind {
  if (/SamsungBrowser/.test(ua)) return "android-samsung";
  if (/Firefox/.test(ua)) return "android-firefox";
  if (/EdgA\//.test(ua)) return "android-edge";
  if (/OPR\/|OPX\/|Opera/.test(ua)) return "android-opera";
  if (/YaBrowser|YaSearchBrowser/.test(ua)) return "android-yandex";
  if (ANDROID_OTHER.test(ua)) return "android-other";
  return "android-chrome";
}

function desktopKind(ua: string): GuideKind {
  if (/Edg\//.test(ua)) return "desktop-edge";
  if (/Firefox|OPR\//.test(ua)) return "unsupported";
  if (/YaBrowser/.test(ua)) return "desktop-other";
  // Brave, Vivaldi and Arc send Chrome's user agent and keep its menu.
  if (/Chrome\//.test(ua)) return "desktop-chrome";
  const safari = /Macintosh/.test(ua) ? /Version\/(\d+)[\d.]* Safari/.exec(ua) : null;
  if (!safari) return "unsupported";
  return Number(safari[1]) >= MAC_SAFARI_MIN ? "mac-safari" : "mac-safari-old";
}

export function guideKind(device: Device): GuideKind {
  const ua = device.userAgent;
  if (device.standalone) return "none";
  if (device.inAppBridge || IN_APP.test(ua)) return "in-app";
  if (device.hasPrompt) return "prompt";
  if (isAppleMobile(ua, device.maxTouchPoints)) return iosKind(ua);
  if (/Android/.test(ua)) return androidKind(ua);
  return desktopKind(ua);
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
  | "browser"
  | "compass";

export interface GuideStep {
  icon: GuideIcon;
  /** Message key. */
  text: string;
}

const step = (icon: GuideIcon, key: string): GuideStep => ({ icon, text: `web.install.${key}` });

const STEPS: Record<GuideKind, GuideStep[]> = {
  prompt: [step("download", "prompt")],
  "ios-safari": [step("share", "iosShare"), step("plus", "iosAdd"), step("check", "confirmAdd")],
  "ios-chrome": [step("share", "iosChromeShare"), step("plus", "iosAdd"), step("check", "confirmAdd")],
  "ios-edge": [
    step("dots-row", "edgeMenu"),
    step("share", "iosMenuShare"),
    step("plus", "iosAdd"),
    step("check", "confirmAdd"),
  ],
  "ios-firefox": [
    step("lines", "iosFirefoxMenu"),
    step("share", "iosMenuShare"),
    step("plus", "iosAdd"),
    step("check", "confirmAdd"),
  ],
  "ios-browser": [step("share", "iosBrowserShare"), step("plus", "iosAdd"), step("check", "confirmAdd")],
  "ios-old": [step("compass", "iosOpenSafari")],
  "mac-safari": [step("menu-bar", "macFile"), step("plus", "macAdd"), step("check", "macConfirm")],
  "mac-safari-old": [step("compass", "macSafariOld")],
  "android-chrome": [step("dots", "androidMenu"), step("plus", "androidAdd"), step("check", "confirmInstall")],
  "android-samsung": [step("lines", "samsungMenu"), step("plus", "samsungAdd"), step("check", "confirmAdd")],
  "android-firefox": [step("dots", "androidMenu"), step("plus", "firefoxAdd"), step("check", "confirmAdd")],
  "android-edge": [step("dots-row", "edgeMenu"), step("plus", "androidEdgeAdd"), step("check", "confirmInstall")],
  "android-opera": [step("dots", "operaMenu"), step("plus", "operaAdd"), step("check", "confirmAdd")],
  "android-yandex": [step("dots", "androidMenu"), step("plus", "yandexAdd"), step("check", "confirmAdd")],
  "android-other": [step("dots", "otherMenu"), step("plus", "otherAdd")],
  "desktop-chrome": [step("dots", "desktopMenu"), step("plus", "chromeAdd"), step("check", "desktopConfirm")],
  "desktop-edge": [step("dots-row", "desktopMenu"), step("plus", "edgeAdd"), step("check", "desktopConfirm")],
  "desktop-other": [step("dots", "otherMenu"), step("plus", "desktopOtherAdd")],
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
const OFFERED_UNPROMPTED: ReadonlySet<GuideKind> = new Set<GuideKind>([
  "prompt",
  "ios-safari",
  "ios-chrome",
  "ios-edge",
  "ios-firefox",
  "ios-browser",
  "ios-old",
  "mac-safari",
  "android-samsung",
  "android-firefox",
  "android-opera",
  "android-yandex",
  "android-other",
  "in-app",
]);

export const isOfferedUnprompted = (kind: GuideKind): boolean => OFFERED_UNPROMPTED.has(kind);

export function shouldOfferGuide(input: {
  kind: GuideKind;
  onboarding: boolean;
  offer: GuideOffer;
  now: number;
}): boolean {
  if (input.onboarding || input.offer.never || !isOfferedUnprompted(input.kind)) return false;
  return input.now >= (input.offer.snoozedUntil ?? 0);
}

const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

/** How the guide was closed: "Not now" (or the cross), "Don't show again", or walked to the end. */
export type GuideExit = "later" | "never" | "done";

export function offerAfter(exit: GuideExit, now: number): GuideOffer {
  return exit === "later" ? { snoozedUntil: now + SNOOZE_MS } : { never: true };
}
