import type { Device } from "../client/device-ports";

// Telegram's in-app browser keeps the plain Safari/Chrome user agent; only its bridge object gives it away.
const TELEGRAM_BRIDGES = ["TelegramWebview", "TelegramWebviewProxy", "TelegramWebviewProxyProto"];

export const device: Device = {
  installed() {
    const onIos = (navigator as Navigator & { standalone?: boolean }).standalone === true;
    return onIos || window.matchMedia("(display-mode: standalone)").matches;
  },
  inTelegram: () => TELEGRAM_BRIDGES.some((name) => name in window),
  userAgent: () => navigator.userAgent,
  touchPoints: () => navigator.maxTouchPoints,
};
