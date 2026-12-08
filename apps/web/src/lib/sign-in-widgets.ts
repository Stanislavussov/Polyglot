const TELEGRAM_SRC = "https://telegram.org/js/telegram-widget.js?22";
const GOOGLE_SRC = "https://accounts.google.com/gsi/client";
const TELEGRAM_REDIRECT_KEY = "tgAuthResult";
const POPUP_MESSAGE = "polyglot:telegram-login";

// Google draws its button only between these widths.
const GOOGLE_MIN_WIDTH = 200;
const GOOGLE_MAX_WIDTH = 400;

const loaded = new Map<string, Promise<void>>();

function loadScript(src: string): Promise<void> {
  const pending =
    loaded.get(src) ??
    new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.async = true;
      script.src = src;
      script.onload = () => resolve();
      script.onerror = () => {
        // A failed load is not cached, so the next attempt can try again.
        loaded.delete(src);
        reject(new Error(`${src} failed to load`));
      };
      document.head.appendChild(script);
    });
  loaded.set(src, pending);
  return pending;
}

export const loadTelegramWidget = () => loadScript(TELEGRAM_SRC);

export function providerButtonWidth(containerWidth: number): number {
  if (containerWidth <= 0) return GOOGLE_MAX_WIDTH;
  return Math.min(GOOGLE_MAX_WIDTH, Math.max(GOOGLE_MIN_WIDTH, Math.round(containerWidth)));
}

function isTelegramUser(value: unknown): value is TelegramLoginUser {
  if (typeof value !== "object" || value === null) return false;
  const user = value as Record<string, unknown>;
  return typeof user.id === "number" && typeof user.auth_date === "number" && typeof user.hash === "string";
}

/** The login Telegram appends as `#tgAuthResult=<base64url JSON>` when its window comes back to our page. */
export function readTelegramRedirect(hash: string): TelegramLoginUser | null {
  const encoded = new URLSearchParams(hash.replace(/^#/, "")).get(TELEGRAM_REDIRECT_KEY);
  if (!encoded) return null;
  try {
    const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return isTelegramUser(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Telegram sometimes finishes its sign-in by sending its window back to our page with the
 * login in the address instead of messaging the opener: on phones, where the popup is a
 * tab, and on a first-ever sign-in. Inside a popup the login goes back to the page that
 * opened it; in a full tab it is returned for this page to sign in with.
 */
export function takeTelegramRedirect(): TelegramLoginUser | null {
  const user = readTelegramRedirect(window.location.hash);
  if (!user) return null;
  history.replaceState(null, "", window.location.pathname + window.location.search);
  const opener = window.opener as Window | null;
  if (opener && !opener.closed) {
    opener.postMessage({ type: POPUP_MESSAGE, user }, window.location.origin);
    window.close();
    return null;
  }
  return user;
}

/**
 * Telegram.Login.auth instead of the embedded widget: the widget runs its data-onauth
 * attribute through eval, which our CSP (no 'unsafe-eval') blocks. `onResult` gets
 * the user, or null when the window was closed without a sign-in; it is called once.
 */
export function openTelegramLogin(
  botId: number,
  lang: string,
  onResult: (user: TelegramLoginUser | null) => void,
): boolean {
  if (!window.Telegram) return false;
  let settled = false;
  const settle = (user: TelegramLoginUser | null) => {
    if (settled) return;
    settled = true;
    window.removeEventListener("message", onMessage);
    onResult(user);
  };
  const onMessage = (event: MessageEvent<unknown>) => {
    if (event.origin !== window.location.origin) return;
    const data = event.data as { type?: unknown; user?: unknown } | null;
    if (data?.type === POPUP_MESSAGE && isTelegramUser(data.user)) settle(data.user);
  };
  window.addEventListener("message", onMessage);
  window.Telegram.Login.auth({ bot_id: botId, request_access: "write", lang }, (user) => settle(user || null));
  return true;
}

function prefersDark(): boolean {
  const theme = document.documentElement.dataset.theme;
  if (theme) return theme === "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/**
 * Google draws its own button (its branding rules). The options match the look of our
 * Telegram button: pill, logo on the left, "Continue with", light or dark like the page.
 */
export async function renderGoogleButton(
  parent: HTMLElement,
  clientId: string,
  lang: string,
  onCredential: (credential: string) => void,
): Promise<void> {
  await loadScript(GOOGLE_SRC);
  const google = window.google;
  if (!google) throw new Error("google identity services missing");
  google.accounts.id.initialize({ client_id: clientId, callback: (response) => onCredential(response.credential) });
  google.accounts.id.renderButton(parent, {
    theme: prefersDark() ? "filled_black" : "outline",
    size: "large",
    shape: "pill",
    text: "continue_with",
    logo_alignment: "left",
    width: providerButtonWidth(parent.clientWidth),
    locale: lang,
  });
}
