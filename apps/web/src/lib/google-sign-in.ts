const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
/** Google sends people back only to addresses registered with the client id, so every sign-in returns here. */
const RETURN_PATH = "/login/";
const STORE_KEY = "polyglot.googleSignIn";

interface Attempt {
  state: string;
  /** The page the learner left from: the login page with its `next`, or Settings when adding Google there. */
  from: string;
}

export function googleSignInUrl(clientId: string, origin: string, state: string, lang: string): string {
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: origin + RETURN_PATH,
    response_type: "id_token",
    scope: "openid profile",
    state,
    // Google refuses an ID token request without one.
    nonce: crypto.randomUUID(),
    prompt: "select_account",
    hl: lang,
  }).toString();
  return url.href;
}

/**
 * The whole page goes to Google and back. Google's own script opens a window that must message this page, and
 * that window stays white when the page cannot hear it: in an installed app, or once a new build reloaded it.
 */
export function startGoogleSignIn(clientId: string, lang: string): void {
  const attempt: Attempt = { state: crypto.randomUUID(), from: window.location.pathname + window.location.search };
  sessionStorage.setItem(STORE_KEY, JSON.stringify(attempt));
  window.location.assign(googleSignInUrl(clientId, window.location.origin, attempt.state, lang));
}

function savedAttempt(): Attempt | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE_KEY) ?? "null") as Partial<Attempt> | null;
    return typeof saved?.state === "string" && typeof saved.from === "string"
      ? { state: saved.state, from: saved.from }
      : null;
  } catch {
    return null;
  }
}

export type GoogleReturn =
  | { kind: "none" }
  /** The answer belongs to another page of ours, which reads it from the same address part. */
  | { kind: "elsewhere"; href: string }
  /** `credential` is null when the learner turned back at Google. */
  | { kind: "here"; from: string; credential: string | null }
  /** Not an answer to a sign-in begun in this window: someone else's link could carry their own account. */
  | { kind: "refused" };

export function readGoogleReturn(hash: string, pathname: string, attempt: Attempt | null): GoogleReturn {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const credential = params.get("id_token");
  const state = params.get("state");
  if (!credential && !(state && params.has("error"))) return { kind: "none" };
  if (!attempt || state !== attempt.state) return { kind: "refused" };
  if (attempt.from.split("?")[0] !== pathname) return { kind: "elsewhere", href: attempt.from + hash };
  return { kind: "here", from: attempt.from, credential };
}

/** Reads Google's answer once: it leaves the address, so a reload or a copied link cannot reuse it. */
export function takeGoogleReturn(): GoogleReturn {
  const answer = readGoogleReturn(window.location.hash, window.location.pathname, savedAttempt());
  if (answer.kind === "elsewhere") window.location.replace(answer.href);
  if (answer.kind === "refused") history.replaceState(null, "", window.location.pathname + window.location.search);
  if (answer.kind === "here") {
    sessionStorage.removeItem(STORE_KEY);
    // Back to the address the learner left, with the page to open after signing in.
    history.replaceState(null, "", answer.from);
  }
  return answer;
}
