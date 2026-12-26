/**
 * Spec — Settings and what opens from it: the languages, the ways to sign in, reminders, test accounts, the report, and
 * the browser extension with what it looked up.
 */
import { it, vi } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { type Answers, expectStory, OFFLINE, openScreen, Refusal } from "./screen";

const plain = fixtures(false, "en");
const { "GET /me": me, "GET /settings": settings } = plain;
const open = (answers: Answers = {}, options = {}) =>
  openScreen("settings", "/settings/", {
    answers: { "PATCH /settings": plain["PATCH /settings"], ...answers },
    ...options,
  });

it("saves the languages, and says what is wrong with them", async () => {
  const refuse = (reason: string) => new Refusal(400, { code: "invalid_settings", reason });
  const screen = await open({ "PATCH /settings": refuse("learning_is_native") });
  await screen.press("Русский");
  await screen.key("Enter", "Deutsch");
  await screen.press("web.common.save");
  await screen.press("English", 1);
  await screen.press("Čeština");
  screen.answer({ "PATCH /settings": refuse("new_reason") });
  await screen.press("web.common.save");
  screen.answer({ "PATCH /settings": plain["PATCH /settings"] });
  await screen.press("web.common.save");
  await screen.press("Čeština");
  expectStory(screen);
});

it("opens on what was kept, and follows the server until something is changed", async () => {
  const kept = { settings: JSON.stringify(settings) };
  const other = { ...settings, nativeLang: "cs", learningLangs: ["en"] };
  expectStory(await open({ "GET /settings": other }, { kept }));
  expectStory(await open({ "GET /settings": OFFLINE }));
});

it("lists the ways to sign in, and adds one", async () => {
  const config = { botId: 1, botLoginUrl: "https://t.me/bot", devLogin: false, googleClientId: "g1", passkey: true };
  const before = () => vi.stubGlobal("PublicKeyCredential", class {});
  const answers = { "GET /auth/config": config, "GET /auth/methods": { methods: ["passkey"] } };
  const screen = await open(answers, { before });
  await screen.press("web.methods.title");
  await screen.press("web.login.google");
  await screen.press("web.login.passkey");
  expectStory(screen);
  const failed = await open({ "GET /auth/methods": OFFLINE });
  await failed.press("web.methods.title");
  expectStory(failed);
});

it("adds the Google account that comes back in the address", async () => {
  const config = { botId: 1, botLoginUrl: "https://t.me/bot", devLogin: true, googleClientId: "g1", passkey: false };
  const attempt = JSON.stringify({ state: "s1", from: "/settings/" });
  const back = (answer: unknown) =>
    openScreen("settings", "/settings/#id_token=t1&state=s1", {
      answers: { "GET /auth/config": config, "POST /auth/link/google": answer },
      before: () => sessionStorage.setItem("polyglot.googleSignIn", attempt),
    });
  expectStory(await back({ methods: ["telegram", "google"] }));
  expectStory(await back(new Refusal(409)));
});

it("plans the reminders", async () => {
  const save = "PATCH /settings/notifications";
  const patched = (patch: object) => ({ ...settings, notifications: { ...settings.notifications, ...patch } });
  const screen = await open({ [save]: patched });
  await screen.press("web.notif.title");
  await screen.press("web.notif.removeTime(time=09:00)");
  await screen.press("web.notif.addTime");
  await screen.key("Enter", "10:00");
  await screen.press("web.notif.type.srs");
  await screen.key("Enter", "web.notif.type.contextual");
  await screen.type("web.notif.context", "Cooking");
  screen.answer({ [save]: OFFLINE });
  await screen.press("web.notif.enabled");
  await screen.wait(500);
  expectStory(screen);
});

it("opens, makes and removes test accounts", async () => {
  const tester = { ...me, features: { ...me.features, testAccounts: true } };
  const items = [7, 8].map((id) => ({ id, plan: "Free", createdAt: `2026-12-0${id - 5}T10:00:00Z` }));
  const screen = await open({
    "GET /me": tester,
    "GET /test-accounts": { items },
    "DELETE /test-accounts/7": null,
    "DELETE /test-accounts/8": new Refusal(409),
    "POST /test-accounts": OFFLINE,
    "POST /test-accounts/8/open": null,
  });
  await screen.press("web.testAccounts.title");
  await screen.press("web.testAccounts.delete: web.testAccounts.name(id=7)");
  await screen.press("web.testAccounts.delete: web.testAccounts.name(id=8)");
  await screen.press("web.testAccounts.create");
  await screen.press("web.testAccounts.open: web.testAccounts.name(id=8)");
  expectStory(screen);
  screen.answer({ "POST /test-accounts": null });
  const inside = await open(
    { "GET /me": { ...me, testAccount: true }, "POST /test-accounts/leave": OFFLINE },
    { whole: true },
  );
  await inside.press("web.testAccounts.leave");
  inside.answer({ "POST /test-accounts/leave": null });
  await inside.press("web.testAccounts.leave");
  expectStory(inside);
});

it("sends a report", async () => {
  const screen = await open({ "POST /report": OFFLINE });
  await screen.press("web.report.title");
  await screen.press("web.report.type.suggestion");
  await screen.press("web.report.area.plan");
  await screen.type("web.report.description", " More games ");
  await screen.act("pastes a picture", () => {
    const paste = new Event("paste", { bubbles: true, cancelable: true });
    const files = [new File(["png"], "shot.png", { type: "image/png" })];
    Object.defineProperty(paste, "clipboardData", { value: { files } });
    document.getElementById("report-form")?.dispatchEvent(paste);
  });
  await screen.press("web.report.send");
  screen.answer({ "POST /report": null });
  await screen.press("web.report.send");
  await screen.wait(3000);
  await screen.press("web.report.title");
  await screen.act("pastes what is no picture", () => {
    const paste = new Event("paste", { bubbles: true, cancelable: true });
    const files = [new File(["x".repeat(4_000_000)], "shot.bmp", { type: "image/bmp" })];
    Object.defineProperty(paste, "clipboardData", { value: { files } });
    document.getElementById("report-form")?.dispatchEvent(paste);
  });
  await screen.press("web.report.cancel");
  expectStory(screen);
});

it("keeps the extension: its connections, its card, what it looked up", async () => {
  const connected = await open({ "DELETE /extensions/1": OFFLINE });
  await connected.press("web.extension.title");
  await connected.press("web.extension.disconnect: Chrome");
  connected.answer({ "DELETE /extensions/1": new Refusal(404) });
  await connected.press("web.extension.disconnect: Chrome");
  await connected.wait(500);
  expectStory(connected);

  const page = plain["GET /extensions/history"];
  const older = { items: [{ ...page.items[0], id: 0, text: "older" }], more: false };
  const screen = await openScreen("extension", "/extension/#history", {
    answers: {
      "GET /extensions/history": (_: never, address: URL) =>
        address.searchParams.has("before") ? older : { ...page, more: true },
      "DELETE /extensions/history/2": null,
      "DELETE /extensions/history": OFFLINE,
      "PUT /extensions/sections": OFFLINE,
    },
  });
  await screen.press("web.translate.showMore");
  await screen.press("web.translate.removeFromHistory(word=pod)");
  await screen.press("web.translate.clearHistory");
  screen.answer({ "DELETE /extensions/history": null });
  await screen.press("web.translate.clearHistory");
  await screen.press("web.lookup.down(name=web.lookup.section.translation)");
  await screen.press("web.lookup.up(name=web.lookup.section.translation)");
  await screen.press("web.lookup.mode.auto");
  await screen.key("Enter", "web.lookup.mode.off");
  await screen.press("web.common.save");
  screen.answer({ "PUT /extensions/sections": plain["GET /extensions/sections"] });
  await screen.press("web.common.save");
  await screen.press("web.explore.locked");
  expectStory(screen);
  const failing = { "GET /extensions/history": OFFLINE, "GET /extensions/sections": OFFLINE };
  expectStory(await openScreen("extension", "/extension/", { answers: failing }));
});

it("connects the extension that asked", async () => {
  const connect = (answers: Answers) => openScreen("extension", "/extension/?challenge=c1", { answers });
  const screen = await connect({ "POST /extensions/code": OFFLINE });
  await screen.press("web.extension.connectButton");
  screen.answer({ "POST /extensions/code": { code: "k1" } });
  await screen.press("web.extension.connectButton");
  await screen.act("the extension takes the code", () => {
    const answer = { type: "polyglot-connect-result", ok: true };
    window.dispatchEvent(new MessageEvent("message", { data: answer, origin: window.location.origin, source: window }));
  });
  expectStory(screen);
  const silent = await connect({ "POST /extensions/code": { code: "k1" } });
  await silent.press("web.extension.connectButton");
  await silent.wait(10_000);
  expectStory(silent);
});
