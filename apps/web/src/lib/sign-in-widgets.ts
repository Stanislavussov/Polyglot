const TELEGRAM_SRC = "https://telegram.org/js/telegram-widget.js?22";
const GOOGLE_SRC = "https://accounts.google.com/gsi/client";
const TELEGRAM_REDIRECT_KEY = "tgAuthResult";
const POPUP_MESSAGE = "polyglot:telegram-login";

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

const LOGIN_NUMBER_FIELDS = ["id", "auth_date"] as const;
const LOGIN_TEXT_FIELDS = ["first_name", "last_name", "username", "photo_url", "hash"] as const;

/**
 * The login Telegram adds to the query when the bot's sign-in button (`login_url`) opens our page.
 * Every signed field must be passed on exactly as it came, or the server's hash check fails.
 */
export function readTelegramButtonLogin(search: string): TelegramLoginUser | null {
  const params = new URLSearchParams(search);
  const login: Record<string, string | number> = {
    id: Number(params.get("id") ?? Number.NaN),
    auth_date: Number(params.get("auth_date") ?? Number.NaN),
  };
  if (!Number.isSafeInteger(login.id) || !Number.isSafeInteger(login.auth_date)) return null;
  for (const field of LOGIN_TEXT_FIELDS) {
    const value = params.get(field);
    if (value !== null) login[field] = value;
  }
  return isTelegramUser(login) ? login : null;
}

/** The rest of the query, such as the page to return to, once the login is read. */
export function withoutTelegramLogin(search: string): string {
  const params = new URLSearchParams(search);
  for (const field of [...LOGIN_NUMBER_FIELDS, ...LOGIN_TEXT_FIELDS]) params.delete(field);
  return params.size > 0 ? `?${params}` : "";
}

/** Reads the bot button's login once: it leaves the address, so a reload or a copied link cannot reuse it. */
export function takeTelegramButtonLogin(): TelegramLoginUser | null {
  const user = readTelegramButtonLogin(window.location.search);
  if (user) history.replaceState(null, "", window.location.pathname + withoutTelegramLogin(window.location.search));
  return user;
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

const GOOGLE_SCOPE = "openid profile";

/**
 * Our own Google button instead of the one Google draws, so every sign-in button looks
 * the same: Google's token client opens its popup on our click and hands back an access
 * token, which the server checks with Google (it must have been issued to our client id).
 * Returns the function to call from the click handler — the popup must open within it.
 */
export async function loadGoogleLogin(clientId: string): Promise<(onResult: (token: string | null) => void) => void> {
  await loadScript(GOOGLE_SRC);
  const oauth2 = window.google?.accounts.oauth2;
  if (!oauth2) throw new Error("google identity services missing");
  let pending: ((token: string | null) => void) | null = null;
  const finish = (token: string | null) => {
    const handler = pending;
    pending = null;
    handler?.(token);
  };
  const client = oauth2.initTokenClient({
    client_id: clientId,
    scope: GOOGLE_SCOPE,
    callback: (response) => finish(response.access_token ?? null),
    error_callback: () => finish(null),
  });
  return (onResult) => {
    pending = onResult;
    client.requestAccessToken();
  };
}
