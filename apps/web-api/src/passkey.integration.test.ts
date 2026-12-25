/**
 * @business Signing in with a passkey: Face ID, a fingerprint or the device's PIN (real Postgres, real signatures).
 *
 * Spec:
 * - A person with neither Telegram nor Google creates an account with a passkey and
 *   opens the same account with it later.
 * - A learner adds passkeys of several devices to one account; Telegram and each
 *   passkey open that account, and it still counts as one way to sign in.
 * - Refused, with no session and no account: a request answered twice, an answer from another
 *   site, from a device that did not check the person, from an unknown or copied passkey, and
 *   an answer to a request made for something or someone else.
 * - A deactivated account does not open.
 * - Switched off in the admin panel, they are not offered, and no request about them is answered.
 */
import { getDb, passkeyRepository } from "@polyglot/adapter-db";
import { DEFAULT_FEATURE_SWITCHES, withSwitches } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { softPasskey } from "./test-helpers/soft-passkey.js";
import { createWebHarness, WEB_ORIGIN, type WebHarness } from "./test-helpers/web-harness.js";

/** They are off until the admin panel says otherwise. */
const PASSKEYS_ON = { settings: { getFeatureGroups: async () => ({}) } };
const INVALID = { code: "invalid_login" };

async function post(web: WebHarness, url: string, payload?: object, cookie = "") {
  const res = await web.app.inject({
    method: "POST",
    url: `/api/auth/${url}`,
    headers: { origin: WEB_ORIGIN, cookie },
    ...(payload && { payload }),
  });
  return {
    status: res.statusCode,
    body: res.json() as { id: number; challenge: string },
    cookie: String(res.headers["set-cookie"] ?? "").split(";")[0] ?? "",
  };
}

const request = async (web: WebHarness, url: string, cookie?: string) =>
  (await post(web, `${url}/request`, undefined, cookie)).body;

async function signUp(web: WebHarness, device = softPasskey({ origin: WEB_ORIGIN })) {
  const answer = device.create(await request(web, "passkey/new"));
  return { device, answer, ...(await post(web, "passkey/new", answer)) };
}

describe("passkey sign-in (integration)", () => {
  it("creates an account without Telegram or Google and opens it again", async () => {
    const web = await createWebHarness(PASSKEYS_ON);

    const created = await signUp(web);
    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({ onboarded: false });
    expect((await web.call(created.cookie, "GET", "/api/auth/methods")).body).toEqual({ methods: ["passkey"] });

    for (let visit = 0; visit < 2; visit++) {
      const again = await post(web, "passkey", created.device.signIn(await request(web, "passkey")));
      expect(again.status).toBe(200);
      expect(again.body.id).toBe(created.body.id);
      expect((await web.call(again.cookie, "GET", "/api/me")).body).toMatchObject({ id: created.body.id });
    }
  });

  it("adds the passkeys of two devices to a Telegram account", async () => {
    const web = await createWebHarness(PASSKEYS_ON);
    const telegram = await web.login(uniqueTelegramId());
    const userId = (telegram.body as { id: number }).id;

    for (const device of [softPasskey({ origin: WEB_ORIGIN }), softPasskey({ origin: WEB_ORIGIN })]) {
      const answer = device.create(await request(web, "link/passkey", telegram.cookie));
      const linked = await post(web, "link/passkey", answer, telegram.cookie);
      expect(linked).toMatchObject({ status: 200, body: { methods: ["telegram", "passkey"] } });

      const opened = await post(web, "passkey", device.signIn(await request(web, "passkey")));
      expect(opened.body.id).toBe(userId);
    }
    expect(await passkeyRepository.listIds(userId)).toHaveLength(2);
  });

  it("asks a device that already has this account's passkey not to make another", async () => {
    const web = await createWebHarness(PASSKEYS_ON);
    const { cookie, device } = await signUp(web);
    expect(await request(web, "link/passkey", cookie)).toMatchObject({
      excludeCredentials: [{ id: device.id.toString("base64url") }],
    });
  });

  it("takes each answer once", async () => {
    const web = await createWebHarness(PASSKEYS_ON);
    const { device, answer } = await signUp(web);
    expect(await post(web, "passkey/new", answer)).toMatchObject({ status: 401, body: INVALID, cookie: "" });

    const signIn = device.signIn(await request(web, "passkey"));
    expect((await post(web, "passkey", signIn)).status).toBe(200);
    expect(await post(web, "passkey", signIn)).toMatchObject({ status: 401, body: INVALID, cookie: "" });
  });

  it.each([
    ["another site", { origin: "http://evil.test" }],
    ["a device that did not check the person", { origin: WEB_ORIGIN, verifiesPerson: false }],
  ])("refuses a passkey from %s", async (_case, site) => {
    const web = await createWebHarness(PASSKEYS_ON);
    expect(await signUp(web, softPasskey(site))).toMatchObject({ status: 401, body: INVALID, cookie: "" });
  });

  it("refuses an unknown passkey, a forged signature and a copied id", async () => {
    const web = await createWebHarness(PASSKEYS_ON);
    const { device, body } = await signUp(web);

    const unknown = softPasskey({ origin: WEB_ORIGIN });
    expect((await post(web, "passkey", unknown.signIn(await request(web, "passkey")))).status).toBe(401);

    // The same id with another key: neither signs in nor takes the id over.
    const copy = softPasskey({ origin: WEB_ORIGIN }, device.id);
    expect((await post(web, "passkey", copy.signIn(await request(web, "passkey")))).status).toBe(401);
    expect((await signUp(web, copy)).status).toBe(401);
    expect((await post(web, "passkey", device.signIn(await request(web, "passkey")))).body.id).toBe(body.id);
  });

  it("refuses an answer to a request made for something or someone else", async () => {
    const web = await createWebHarness(PASSKEYS_ON);
    const owner = await signUp(web);
    const other = await signUp(web);
    const device = softPasskey({ origin: WEB_ORIGIN });

    const forOwner = device.create(await request(web, "link/passkey", owner.cookie));
    expect(await post(web, "link/passkey", forOwner, other.cookie)).toMatchObject({ status: 400, body: INVALID });
    const forLink = device.create(await request(web, "link/passkey", owner.cookie));
    expect((await post(web, "passkey/new", forLink)).status).toBe(401);
    const forSignIn = device.create(await request(web, "passkey"));
    expect((await post(web, "passkey/new", forSignIn)).status).toBe(401);
    const forSignUp = owner.device.signIn(await request(web, "passkey/new"));
    expect((await post(web, "passkey", forSignUp)).status).toBe(401);
  });

  it("refuses a malformed answer and linking without a session", async () => {
    const web = await createWebHarness(PASSKEYS_ON);
    for (const payload of [{}, { id: "x" }, { id: "x", response: { clientDataJSON: "e30" } }]) {
      expect((await post(web, "passkey", payload)).status).toBe(401);
      expect((await post(web, "passkey/new", payload)).status).toBe(401);
    }
    expect((await post(web, "link/passkey/request")).status).toBe(401);
  });

  it("does not open a deactivated account", async () => {
    const web = await createWebHarness(PASSKEYS_ON);
    const { device, body } = await signUp(web);
    await getDb().$client`update users set is_active = false where id = ${body.id}`;
    expect(await post(web, "passkey", device.signIn(await request(web, "passkey")))).toMatchObject({
      status: 401,
      cookie: "",
    });
  });

  it("answers nothing about passkeys while they are switched off", async () => {
    const web = await createWebHarness({
      settings: { getFeatureGroups: async () => withSwitches({}, DEFAULT_FEATURE_SWITCHES) },
    });
    expect((await web.call("", "GET", "/api/auth/config")).body).toMatchObject({ passkey: false });
    for (const url of ["passkey/request", "passkey", "passkey/new/request", "passkey/new"]) {
      expect(await post(web, url)).toMatchObject({ status: 403, body: { code: "sign_in_off" } });
    }
    const { cookie } = await web.login(uniqueTelegramId());
    expect((await post(web, "link/passkey/request", undefined, cookie)).status).toBe(403);
  });
});
