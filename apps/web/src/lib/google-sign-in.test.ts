import { describe, expect, it } from "vitest";
import { googleSignInUrl, readGoogleReturn } from "./google-sign-in";

const login = { state: "s1", from: "/login/?next=%2Fdictionary%2F" };

describe("googleSignInUrl", () => {
  it("asks Google for an ID token and to come back to the one registered address", () => {
    const url = new URL(googleSignInUrl("client-1", "https://learn.example", "s1", "cs"));
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: "client-1",
      redirect_uri: "https://learn.example/login/",
      response_type: "id_token",
      scope: "openid profile",
      state: "s1",
      hl: "cs",
    });
    expect(url.searchParams.get("nonce")).toBeTruthy();
  });
});

describe("readGoogleReturn", () => {
  it("gives the token to the login page, with the page to open next", () => {
    expect(readGoogleReturn("#state=s1&id_token=a.b.c", "/login/", login)).toEqual({
      kind: "here",
      from: login.from,
      credential: "a.b.c",
    });
  });

  it("sends the answer on to Settings when Google was being added there", () => {
    const attempt = { state: "s1", from: "/settings/" };
    const hash = "#state=s1&id_token=a.b.c";
    const first = readGoogleReturn(hash, "/login/", attempt);
    expect(first).toEqual({ kind: "elsewhere", href: `/settings/${hash}` });
    expect(readGoogleReturn(hash, "/settings/", attempt)).toMatchObject({ kind: "here", credential: "a.b.c" });
  });

  it("treats turning back at Google as no token, not as a failure", () => {
    expect(readGoogleReturn("#error=access_denied&state=s1", "/login/", login)).toMatchObject({
      kind: "here",
      credential: null,
    });
  });

  it("refuses a token this window did not ask for", () => {
    expect(readGoogleReturn("#state=other&id_token=a.b.c", "/login/", login)).toEqual({ kind: "refused" });
    expect(readGoogleReturn("#id_token=a.b.c", "/login/", login)).toEqual({ kind: "refused" });
    expect(readGoogleReturn("#state=s1&id_token=a.b.c", "/login/", null)).toEqual({ kind: "refused" });
  });

  it("ignores an ordinary address and Telegram's answer", () => {
    expect(readGoogleReturn("", "/login/", login)).toEqual({ kind: "none" });
    expect(readGoogleReturn("#tgAuthResult=abc", "/login/", login)).toEqual({ kind: "none" });
  });
});
