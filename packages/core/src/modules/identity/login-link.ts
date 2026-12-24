/**
 * Signing in to the site through the bot. The page keeps a random secret and puts only its hash, the
 * challenge, into `t.me/<bot>?start=signin_<challenge>`. The person confirms in the bot, and the page
 * trades the secret for a session: the sign-in ends in the window it began in, whichever browser,
 * installed app or Telegram window that is, and whoever sees the link alone cannot use it.
 */
/** Where the sign-in began, so the bot can say where to go back to. */
export type SignInFrom = "page" | "app";
const PREFIX: Record<SignInFrom, string> = { page: "signin_", app: "signapp_" };
/** SHA-256 in base64url. */
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;
const CODE_DIGITS = 4;

const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

export const newLoginSecret = (): string => base64url(crypto.getRandomValues(new Uint8Array(32)));

export async function loginChallenge(secret: string): Promise<string> {
  return base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret))));
}

/** The short code shown on the page and in the bot, so a person can tell their own sign-in from a link someone sent. */
export function loginCode(challenge: string): string {
  let sum = 0;
  for (const char of challenge) sum = (sum * 31 + char.charCodeAt(0)) % 10 ** CODE_DIGITS;
  return String(sum).padStart(CODE_DIGITS, "0");
}

export const signInStartPayload = (challenge: string, from: SignInFrom): string => PREFIX[from] + challenge;

/** null = not a sign-in link. */
export function readSignInStartPayload(payload: string): { challenge: string; from: SignInFrom } | null {
  for (const from of ["page", "app"] as const) {
    const challenge = payload.slice(PREFIX[from].length);
    if (payload.startsWith(PREFIX[from]) && CHALLENGE.test(challenge)) return { challenge, from };
  }
  return null;
}
