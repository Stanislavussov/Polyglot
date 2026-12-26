/**
 * Spec — what stands around every page: the menu and the way through the site, signing out, the strips over the page,
 * reminders that move to the installed app, and who is sent elsewhere.
 */
import { expect, it, vi } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { type Answers, expectStory, Late, OFFLINE, openScreen, Refusal } from "./screen";

const plain = fixtures(false, "en");
const { "GET /me": me, "GET /settings": settings } = plain;
const open = (page: string, address: string, answers: Answers = {}, options = {}) =>
  openScreen(page, address, { whole: true, answers, ...options });
const tell = (detail: string) => window.dispatchEvent(new CustomEvent("stand-in", { detail }));

/** The device keeps a subscription, and lets the app be installed or not. */
function device({ installed = false, permission = "default", asked = "granted", subscribed = false } = {}) {
  const subscription = {
    endpoint: "https://push.test/1",
    toJSON: () => ({ endpoint: "https://push.test/1", keys: { p256dh: "p", auth: "a" } }),
    unsubscribe: async () => tell("> unsubscribes"),
  };
  const pushManager = {
    getSubscription: async () => (subscribed ? subscription : null),
    subscribe: async () => {
      tell("> subscribes");
      return subscription;
    },
  };
  const registration = { pushManager, addEventListener() {}, update: async () => undefined };
  const serviceWorker = {
    ready: Promise.resolve(registration),
    register: async () => registration,
    getRegistration: async () => registration,
    addEventListener() {},
  };
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: serviceWorker });
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", {
    permission,
    requestPermission: async () => {
      tell("> asks to send notifications");
      return asked;
    },
  });
  const matchMedia = window.matchMedia.bind(window);
  vi.stubGlobal("matchMedia", (query: string) => {
    if (!query.includes("standalone")) return matchMedia(query);
    return { matches: installed, addEventListener() {}, removeEventListener() {} };
  });
}
const pushed = { ...settings, notifications: { ...settings.notifications, pushPublicKey: "AAAA" } };

it("goes through the site by its menu, and back", async () => {
  const screen = await open("settings", "/settings/");
  await screen.press("web.nav.openMenu. web.friends.news(n=5)");
  await screen.press("web.nav.closeMenu");
  await screen.wait(500);
  await screen.press("web.nav.collapseMenu");
  await screen.press("web.nav.expandMenu");
  await screen.press("web.friends.title");
  await screen.act("goes back", () => {
    window.history.replaceState(null, "", "/settings/");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await screen.act("goes to what is no page", () => {
    window.history.replaceState(null, "", "/nowhere/");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expectStory(screen);
});

it("signs out and leaves nothing of the learner behind", async () => {
  const kept = { "web.sidebar": "1", "polyglot.owner": "1", "web.monster": "null" };
  const answers = { "POST /push/unsubscribe": OFFLINE };
  const screen = await open("plan", "/plan/", answers, { kept, before: () => device({ subscribed: true }) });
  await screen.press("anna");
  await screen.press("web.nav.signOut");
  expectStory(screen);
  expect({ ...localStorage }).toEqual({ "web.sidebar": "1" });
});

it("sends elsewhere whoever has not finished the first steps", async () => {
  expectStory(await open("settings", "/settings/?a=1", { "GET /me": { ...me, onboarded: false } }));
});

it("closes a page that was closed for the learner", async () => {
  const access = { ...me.access, talk: "locked", radio: "off" };
  expectStory(await open("talk", "/learn/talk/", { "GET /me": { ...me, access } }));
  expectStory(await open("radio", "/learn/radio/", { "GET /me": { ...me, access } }));
});

it("tells of a reward, of the only way to sign in, and of the app", async () => {
  const rewarded = await open("translate", "/translate/", { "GET /me": { ...me, newRewards: ["first-word"] } });
  await rewarded.press("web.push.noticeClose");
  expectStory(rewarded);
  const kept = { "web.secondWay": "1" };
  const passkey = await open("translate", "/translate/", {}, { kept });
  await passkey.press("web.passkey.strip");
  expectStory(passkey);
  expect(localStorage.getItem("web.secondWay")).toBeNull();
  const hidden = await open("translate", "/translate/", {}, { kept });
  await hidden.press("web.push.noticeClose");
  expectStory(hidden);
});

it("offers the install window of the browser, and takes no for an answer", async () => {
  const offer = async (outcome: string) => {
    const late = new Late();
    const screen = await open("translate", "/translate/", { "GET /settings": late });
    await screen.act("the browser can install it", () => {
      const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
        prompt: async () => tell("> the browser's own window"),
        userChoice: Promise.resolve({ outcome }),
      });
      window.dispatchEvent(event);
      late.give(settings);
    });
    return screen;
  };
  for (const outcome of ["accepted", "dismissed"]) {
    const screen = await offer(outcome);
    await screen.press("web.pwa.installTitle");
    expectStory(screen);
  }
  const later = await offer("accepted");
  await later.press("web.install.later");
  expectStory(later);
});

it("moves the reminders to the installed app", async () => {
  const subscribe = "POST /push/subscribe";
  const moved = { ...pushed, notifications: { ...pushed.notifications, channel: "web" } };
  const answers = { "GET /settings": pushed, [subscribe]: moved };
  const visit = (options: object, more: Answers = {}, kept = {}) =>
    open(
      "translate",
      "/translate/",
      { ...answers, ...more },
      { kept, before: () => device({ installed: true, ...options }) },
    );
  const silent = await visit({ permission: "granted" });
  await silent.press("web.push.noticeClose");
  expectStory(silent);
  const asked = await visit({});
  await asked.press("web.push.bannerEnable");
  expectStory(asked);
  const refused = await visit({ asked: "denied" });
  await refused.press("web.push.bannerEnable");
  expectStory(refused);
  const declined = await visit({});
  await declined.press("web.push.bannerDismiss");
  expectStory(declined);
  expectStory(await visit({ permission: "granted" }, { [subscribe]: new Refusal(500) }));
  const save = "PATCH /settings/notifications";
  const kept = (patch: object) => ({ ...pushed, notifications: { ...moved.notifications, ...patch } });
  const chosen = await open(
    "settings",
    "/settings/",
    { ...answers, [save]: kept },
    {
      before: () => device({ installed: true }),
      kept: { "polyglot.push.offerDismissed": "1" },
      whole: false,
    },
  );
  await chosen.press("web.notif.title");
  await chosen.press("web.notif.channel.web");
  await chosen.press("web.notif.channel.bot");
  expectStory(chosen);
});

it("says when the network is gone", async () => {
  const screen = await open("plan", "/plan/");
  await screen.act("the network goes", () => window.dispatchEvent(new Event("offline")));
  await screen.act("the network is back", () => window.dispatchEvent(new Event("online")));
  expectStory(screen);
});

it("follows a finger that pulls the menu out", async () => {
  const screen = await open("plan", "/plan/");
  const swipe = (from: number, to: number) => () => {
    const at = (x: number) => ({ clientX: x, clientY: 300 });
    const touch = (type: string, x: number, touches: object[]) =>
      window.dispatchEvent(Object.assign(new Event(type), { touches, changedTouches: [at(x)] }));
    touch("touchstart", from, [at(from)]);
    touch("touchend", to, []);
  };
  vi.stubGlobal("innerWidth", 390);
  const matchMedia = window.matchMedia.bind(window);
  vi.stubGlobal("matchMedia", (query: string) =>
    query.includes("min-width: 768px") ? { matches: false } : matchMedia(query),
  );
  await screen.act("pulls from the edge", swipe(385, 200));
  await screen.act("pushes it back", swipe(150, 380));
  expectStory(screen);
});
