/**
 * Spec — signing in: which ways are offered, waiting for the bot, a login that comes back in the address, a passkey, a
 * friend's or a promo link on the way, and the one-time link of a test account.
 */
import { createHash } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { type Answers, expectStory, Late, OFFLINE, openScreen, Refusal } from "./screen";

const me = fixtures(false, "en")["GET /me"];
const config = {
  botId: 1,
  botLoginUrl: "https://t.me/bot",
  devLogin: false,
  googleClientId: "g1",
  passkey: true,
};
const nobody = { "GET /me": new Refusal(401), "GET /auth/config": config };
const withPasskeys = () => {
  vi.stubGlobal("PublicKeyCredential", class {});
  // The link to the bot carries a secret: the same one each time here.
  vi.spyOn(crypto, "getRandomValues").mockImplementation((bytes) => bytes);
  // The browser's own hash answers from another thread, sooner or later than the page is drawn.
  vi.spyOn(crypto.subtle, "digest").mockImplementation(async (_, data) => {
    const bytes = ArrayBuffer.isView(data)
      ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
      : new Uint8Array(data);
    return new Uint8Array(createHash("sha256").update(bytes).digest()).buffer;
  });
};
const open = (answers: Answers = {}, address = "/login/", options = {}) =>
  openScreen("login", address, { answers: { ...nobody, ...answers }, before: withPasskeys, ...options });
/** Telegram opens beside the page. */
const stay = (event: Event) => {
  if (event.target instanceof Element && event.target.closest("a[target=_blank]")) event.preventDefault();
};
beforeAll(() => document.addEventListener("click", stay));
afterAll(() => document.removeEventListener("click", stay));
const settled = () => vi.waitFor(() => expect(document.querySelector("a.provider-btn")).toBeTruthy());

it("waits for the bot, and signs in when it was confirmed", async () => {
  const claim = "POST /auth/telegram/claim";
  const screen = await open({ [claim]: { me: null } });
  await screen.act("the ways to sign in come", settled);
  await screen.press("web.login.button");
  await screen.press("web.login.cancel");
  await screen.act("the ways to sign in come", settled);
  await screen.press("web.login.button");
  screen.answer({ [claim]: OFFLINE });
  await screen.wait(2000);
  screen.answer({ [claim]: { me } });
  await screen.wait(2000);
  expectStory(screen);
  expect(Object.keys(localStorage).sort()).toEqual(["polyglot.owner"]);
});

it("gives up on the bot", async () => {
  const screen = await open({ "POST /auth/telegram/claim": new Refusal(401) });
  await screen.act("the ways to sign in come", settled);
  await screen.press("web.login.button");
  expectStory(screen);
});

it("signs in with a passkey, or tells that this device has none", async () => {
  const screen = await open({ "POST /auth/passkey/request": OFFLINE });
  await screen.act("the ways to sign in come", settled);
  await screen.press("web.login.passkey");
  await screen.press("web.passkey.signIn");
  await screen.press("web.passkey.create");
  await screen.press("web.login.cancel");
  expectStory(screen);
});

it("signs in with what Telegram or Google brought in the address", async () => {
  const telegram = "/login/?id=1&auth_date=2&hash=h&first_name=Anna&next=%2Fdictionary%2F";
  expectStory(await open({ "POST /auth/telegram": me }, telegram));
  const refused = await open({ "POST /auth/telegram": new Refusal(401) }, telegram);
  await refused.act("the ways to sign in come", settled);
  expectStory(refused);
  const google = (state: string) =>
    open({ "POST /auth/google": me }, `/login/#id_token=t1&state=${state}`, {
      before: () => {
        withPasskeys();
        sessionStorage.setItem("polyglot.googleSignIn", JSON.stringify({ state: "s1", from: "/login/" }));
      },
    });
  expectStory(await google("s1"));
  const foreign = await google("s2");
  await foreign.act("the ways to sign in come", settled);
  expectStory(foreign);
});

it("knows whoever is signed in, and says when the server is away", async () => {
  expectStory(await open({ "GET /me": me }, "/login/?next=%2Freview%2F"));
  const screen = await open({ "GET /auth/config": OFFLINE });
  await screen.wait(4000);
  await screen.press("web.common.retry");
  expectStory(screen);
});

it("says what waits after signing in", async () => {
  const dev = { "GET /auth/config": { ...config, devLogin: true }, "POST /auth/dev": me };
  for (const next of ["/promo/?code=GIFT", "/friends/?invite=abc", "/friends/?invite=w.abc"]) {
    const screen = await open(dev, `/login/?next=${encodeURIComponent(next)}`);
    await screen.press("Dev login");
    expectStory(screen);
  }
});

it("enters a test account by its link, once", async () => {
  const enter = "POST /auth/test-link";
  const late = new Late();
  const screen = await openScreen("test", "/test/#token1", {
    answers: { [enter]: OFFLINE },
    kept: { "web.sidebar": "1", settings: "{}", "polyglot.owner": "3" },
  });
  await screen.press("web.testLink.enter");
  screen.answer({ [enter]: late });
  await screen.press("web.testLink.enter");
  await screen.act("it opens", () => late.give({ id: 9, leaves: "admin" }));
  expectStory(screen);
  expect({ ...localStorage }).toMatchSnapshot();
  const gone = await openScreen("test", "/test/#token1", { answers: { [enter]: new Refusal(404) } });
  await gone.press("web.testLink.enter");
  expectStory(gone);
  expectStory(await openScreen("test", "/test/"));
});
