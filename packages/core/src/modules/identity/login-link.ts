/** `t.me/<bot>?start=login…`: the login page writes this payload, the bot reads it. */
const LOGIN_PAYLOAD = "login";
/** Telegram drops a longer `start` value, and with it the whole sign-in. */
const MAX_START_LENGTH = 64;
// One leading slash only: "//host" and "/\host" are other sites to a browser.
const SITE_PATH = /^\/(?![/\\])[\x21-\x7e]*$/;
const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g;
/** Marks a packed UUID; a path never holds this character itself. */
const PACKED = "\0";

// A talk's review link holds a UUID, 36 characters that alone overrun the limit: 16 raw bytes fit.
const packUuids = (path: string): string =>
  path.replace(UUID, (uuid) => {
    const bytes = uuid.replace(/-/g, "").match(/../g) ?? [];
    return PACKED + bytes.map((hex) => String.fromCharCode(Number.parseInt(hex, 16))).join("");
  });

function unpackUuids(packed: string): string {
  let path = "";
  for (let i = 0; i < packed.length; i++) {
    if (packed[i] !== PACKED) {
      path += packed[i];
      continue;
    }
    const hex = [...packed.slice(i + 1, i + 17)].map((c) => c.charCodeAt(0).toString(16).padStart(2, "0")).join("");
    path += hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
    i += 16;
  }
  return path;
}

function withPath(path: string): string {
  return `${LOGIN_PAYLOAD}_${btoa(packUuids(path)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}

/** The payload that brings the learner back to `path` (as `location` spells it: percent-encoded). */
export function loginStartPayload(path: string | null): string {
  if (!path || !SITE_PATH.test(path)) return LOGIN_PAYLOAD;
  // A path too long for Telegram loses its query first: the right page beats the home page.
  const fits = [path, path.split("?")[0] ?? path].map(withPath).find((payload) => payload.length <= MAX_START_LENGTH);
  return fits ?? LOGIN_PAYLOAD;
}

/** null = not a sign-in link. Anyone can write one, so only a path of our own site is handed back. */
export function readLoginStartPayload(payload: string): { path: string | null } | null {
  if (payload === LOGIN_PAYLOAD) return { path: null };
  if (!payload.startsWith(`${LOGIN_PAYLOAD}_`)) return null;
  const encoded = payload
    .slice(LOGIN_PAYLOAD.length + 1)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  try {
    const path = unpackUuids(atob(encoded));
    return { path: SITE_PATH.test(path) ? path : null };
  } catch {
    return { path: null };
  }
}
