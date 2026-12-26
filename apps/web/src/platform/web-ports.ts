import type { Ports } from "../client/ports";
import { replacePage } from "../lib/came-from";
import { api } from "./api";
import { openFriendStream } from "./friend-stream";
import { haptic } from "./haptics";
import { keptToday } from "./kept-today";
import { learnApi } from "./learn-api";
import { lessonApi } from "./lesson-api";
import { presence } from "./presence";
import { release } from "./required-update";
import { request } from "./server";
import { onServerPlan } from "./server-plan";
import { onServerWrite } from "./server-writes";
import { talkApi } from "./talk-api";

type Messages = Record<string, string>;
// Lazy per-language chunks: a learner downloads only English and their own language.
const loaders = import.meta.glob<Messages>(["../i18n/generated/*.json", "!../i18n/generated/en.json"], {
  import: "default",
});
// English ships in the main bundle so the page still reads as text when settings fail to load.
const bundledEnglish = import.meta.glob<Messages>("../i18n/generated/en.json", { import: "default", eager: true });

/** How the site does what `client/` asks for. A phone app has a file of its own like this one. */
export const webPorts: Ports = {
  // Read when used: a test that stands in for this module gives only what it needs of it.
  get api() {
    return api;
  },
  get learnApi() {
    return learnApi;
  },
  get talkApi() {
    return talkApi;
  },
  get lessonApi() {
    return lessonApi;
  },
  requests: { send: (path, body) => request<void>("POST", path, body) },
  haptics: { play: (event) => haptic(event) },
  clock: { now: () => performance.now() },
  today: {
    read: <T>(key: string) => keptToday<T>(key).read(),
    write: <T>(key: string, value: T | null) => keptToday<T>(key).write(value),
  },
  storage: {
    get(key) {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    },
  },
  texts: {
    english: bundledEnglish["../i18n/generated/en.json"] ?? {},
    async load(code) {
      return (await loaders[`../i18n/generated/${code}.json`]?.()) ?? {};
    },
    speaks(code) {
      document.documentElement.lang = code;
    },
  },
  pages: { origin: () => window.location.origin, replace: replacePage },
  clipboard: { write: (text) => navigator.clipboard.writeText(text) },
  serverPlan: { follow: (listener) => onServerPlan(listener) },
  serverWrites: { follow: (listener) => onServerWrite(listener) },
  presence,
  friendStream: { open: openFriendStream },
  release,
  ids: { next: () => crypto.randomUUID() },
  exclusive: {
    async run(name, action) {
      const locks = globalThis.navigator?.locks;
      await (locks ? locks.request(name, action) : action());
    },
  },
};
