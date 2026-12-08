import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { createGoogleVerifier } from "./google.js";

const CLIENT_ID = "client.apps.googleusercontent.com";

async function googleKeys() {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "k1", alg: "RS256" };
  const sign = (claims: Record<string, unknown>, expires = "1h") =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: "RS256", kid: "k1" })
      .setIssuer("https://accounts.google.com")
      .setAudience(CLIENT_ID)
      .setIssuedAt()
      .setExpirationTime(expires)
      .sign(privateKey);
  return { keys: createLocalJWKSet({ keys: [jwk] }), sign };
}

describe("google verifier", () => {
  it("accepts a token Google signed for our client and returns the stable account id", async () => {
    const { keys, sign } = await googleKeys();
    const verifier = createGoogleVerifier(CLIENT_ID, keys);

    expect(await verifier.verify(await sign({ sub: "1234", given_name: "Ann", email: "a@x.test" }))).toEqual({
      channel: "google",
      externalId: "1234",
      username: "Ann",
    });
  });

  it("refuses a token minted for another app", async () => {
    const { keys, sign } = await googleKeys();
    const verifier = createGoogleVerifier("someone-else", keys);

    expect(await verifier.verify(await sign({ sub: "1234" }))).toBeNull();
  });

  it("refuses an expired token and a token signed by another key", async () => {
    const google = await googleKeys();
    const forger = await googleKeys();
    const verifier = createGoogleVerifier(CLIENT_ID, google.keys);

    expect(await verifier.verify(await google.sign({ sub: "1234" }, "-1m"))).toBeNull();
    expect(await verifier.verify(await forger.sign({ sub: "1234" }))).toBeNull();
    expect(await verifier.verify("not-a-jwt")).toBeNull();
  });
});

/** Google's tokeninfo and userinfo endpoints at their boundary: a token is a key into `tokens`. */
function fakeGoogleApi(tokens: Record<string, { aud: string; sub: string; given_name?: string }>) {
  const calls: string[] = [];
  const fetchFn = async (input: string | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input));
    calls.push(url.pathname);
    if (url.pathname === "/tokeninfo") {
      const info = tokens[url.searchParams.get("access_token") ?? ""];
      if (!info) return Response.json({ error: "invalid_token" }, { status: 400 });
      return Response.json({ aud: info.aud, azp: info.aud, sub: info.sub, expires_in: "3599" });
    }
    const bearer = new Headers(init?.headers).get("authorization")?.replace("Bearer ", "") ?? "";
    const info = tokens[bearer];
    if (!info) return Response.json({ error: "invalid_token" }, { status: 401 });
    return Response.json({ sub: info.sub, given_name: info.given_name });
  };
  return { fetchFn, calls };
}

describe("google verifier, access token from our own Google button", () => {
  const unusedKeys = createLocalJWKSet({ keys: [] });

  it("accepts a token Google issued to our client and returns the stable account id and first name", async () => {
    const google = fakeGoogleApi({ "ya29.ours": { aud: CLIENT_ID, sub: "1234", given_name: "Ann" } });
    const verifier = createGoogleVerifier(CLIENT_ID, unusedKeys, google.fetchFn);

    expect(await verifier.verify("ya29.ours")).toEqual({ channel: "google", externalId: "1234", username: "Ann" });
  });

  it("refuses a token issued to another app, before asking whose account it is", async () => {
    const google = fakeGoogleApi({ "ya29.theirs": { aud: "someone-else", sub: "1234", given_name: "Ann" } });
    const verifier = createGoogleVerifier(CLIENT_ID, unusedKeys, google.fetchFn);

    expect(await verifier.verify("ya29.theirs")).toBeNull();
    expect(google.calls).toEqual(["/tokeninfo"]);
  });

  it("refuses a token Google does not know (forged, revoked or expired)", async () => {
    const verifier = createGoogleVerifier(CLIENT_ID, unusedKeys, fakeGoogleApi({}).fetchFn);

    expect(await verifier.verify("ya29.forged")).toBeNull();
  });

  it("still signs in without a first name when the profile cannot be read", async () => {
    const google = fakeGoogleApi({ "ya29.ours": { aud: CLIENT_ID, sub: "1234" } });
    const verifier = createGoogleVerifier(CLIENT_ID, unusedKeys, google.fetchFn);

    expect(await verifier.verify("ya29.ours")).toEqual({ channel: "google", externalId: "1234", username: null });
  });

  it("refuses when Google cannot be reached", async () => {
    const offline = async (): Promise<Response> => {
      throw new TypeError("fetch failed");
    };
    const verifier = createGoogleVerifier(CLIENT_ID, unusedKeys, offline);

    expect(await verifier.verify("ya29.ours")).toBeNull();
  });
});
