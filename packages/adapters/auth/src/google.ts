import type { LoginVerifier, VerifiedLogin } from "@polyglot/core";
import { createRemoteJWKSet, type JWTVerifyGetKey, jwtVerify } from "jose";

export const GOOGLE_CHANNEL = "google";
const GOOGLE_CERTS = new URL("https://www.googleapis.com/oauth2/v3/certs");
const TOKEN_INFO = "https://oauth2.googleapis.com/tokeninfo";
const USER_INFO = "https://openidconnect.googleapis.com/v1/userinfo";
// Google signs ID tokens with either issuer spelling.
const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

type FetchFn = (input: string | URL, init?: RequestInit) => Promise<Response>;

function looksLikeJwt(credential: string): boolean {
  return credential.split(".").length === 3;
}

async function readJson(response: Promise<Response>): Promise<Record<string, unknown> | null> {
  const answer = await response;
  if (!answer.ok) return null;
  const body: unknown = await answer.json();
  return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
}

/**
 * "Sign in with Google". Two proofs reach us:
 * - an ID token (Google's own button): signature against Google's keys, issuer,
 *   expiry and that it was minted for our client id;
 * - an access token (our own button through Google's token client, so it can look
 *   like every other sign-in button): Google's tokeninfo must name our client id as
 *   its audience — a token another app obtained for the same person is refused.
 * `sub` is the account id — never the email, which a Google account can change.
 */
export function createGoogleVerifier(
  clientId: string,
  keys: JWTVerifyGetKey = createRemoteJWKSet(GOOGLE_CERTS),
  fetchFn: FetchFn = fetch,
): LoginVerifier {
  async function verifyIdToken(credential: string): Promise<VerifiedLogin | null> {
    const { payload } = await jwtVerify(credential, keys, { issuer: GOOGLE_ISSUERS, audience: clientId });
    if (typeof payload.sub !== "string" || payload.sub === "") return null;
    const name = typeof payload.given_name === "string" ? payload.given_name : null;
    return { channel: GOOGLE_CHANNEL, externalId: payload.sub, username: name };
  }

  async function verifyAccessToken(token: string): Promise<VerifiedLogin | null> {
    const info = await readJson(fetchFn(`${TOKEN_INFO}?access_token=${encodeURIComponent(token)}`));
    if (info?.aud !== clientId || typeof info.sub !== "string" || info.sub === "") return null;
    // The name only labels a new account, so a profile that cannot be read does not stop the sign-in.
    const profile = await readJson(fetchFn(USER_INFO, { headers: { authorization: `Bearer ${token}` } })).catch(
      () => null,
    );
    const name = profile?.sub === info.sub && typeof profile.given_name === "string" ? profile.given_name : null;
    return { channel: GOOGLE_CHANNEL, externalId: info.sub, username: name };
  }

  return {
    channel: GOOGLE_CHANNEL,
    async verify(credential: string): Promise<VerifiedLogin | null> {
      try {
        return looksLikeJwt(credential) ? await verifyIdToken(credential) : await verifyAccessToken(credential);
      } catch {
        return null;
      }
    },
  };
}
