import type { DeviceStorage, Ports } from "../client/ports";
import { replacePage } from "../lib/came-from";
import { api } from "./api";
import { attention } from "./attention";
import { openFriendStream } from "./friend-stream";
import { gameBooks } from "./game-books";
import { gameStages } from "./game-stages";
import { haptic } from "./haptics";
import { keptToday } from "./kept-today";
import { createKidsMusic } from "./kids-music";
import { createKidsVoice } from "./kids-voice";
import { learnApi } from "./learn-api";
import { lessonApi } from "./lesson-api";
import { lessonEars } from "./lesson-capture";
import { lockLibrary } from "./lock-books";
import { photos } from "./photos";
import { gameSounds } from "./phrase-run/sound";
import { player } from "./player";
import { presence } from "./presence";
import { radios } from "./radio-sound";
import { recorder } from "./recorder";
import { release } from "./required-update";
import { request } from "./server";
import { onServerPlan } from "./server-plan";
import { onServerWrite } from "./server-writes";
import { speakers } from "./speakers";
import { talkApi } from "./talk-api";
import { look } from "./theme";
import { tutorVoices } from "./tutor-voice";
import { callMicrophone } from "./wav-recorder";

type Messages = Record<string, string>;
// Lazy per-language chunks: a learner downloads only English and their own language.
const loaders = import.meta.glob<Messages>(["../i18n/generated/*.json", "!../i18n/generated/en.json"], {
  import: "default",
});
// English ships in the main bundle so the page still reads as text when settings fail to load.
const bundledEnglish = import.meta.glob<Messages>("../i18n/generated/en.json", { import: "default", eager: true });

/** Even naming the storage throws where the browser has it off. */
function keptIn(storage: () => Storage): DeviceStorage {
  return {
    get(key) {
      try {
        return storage().getItem(key);
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        if (value === null) storage().removeItem(key);
        else storage().setItem(key, value);
        return true;
      } catch {
        return false;
      }
    },
  };
}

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
  storage: keptIn(() => localStorage),
  visit: keptIn(() => sessionStorage),
  texts: {
    english: bundledEnglish["../i18n/generated/en.json"] ?? {},
    async load(code) {
      return (await loaders[`../i18n/generated/${code}.json`]?.()) ?? {};
    },
    speaks(code) {
      document.documentElement.lang = code;
    },
    ofDevice: () => navigator.language,
  },
  pages: {
    origin: () => window.location.origin,
    replace: replacePage,
    go: (href) => window.location.assign(href),
  },
  clipboard: {
    write: (text) => navigator.clipboard.writeText(text),
    // Reading needs a secure page and a browser that offers it; without it the long-press menu still pastes.
    readable: () => typeof navigator !== "undefined" && typeof navigator.clipboard?.readText === "function",
    read: () => navigator.clipboard.readText(),
  },
  recorder,
  player,
  speakers,
  callMicrophone,
  tutorVoices,
  lessonEars,
  attention,
  look,
  lockLibrary,
  gameBooks,
  gameSounds,
  gameStages,
  radios,
  kidsSounds: { voice: createKidsVoice, music: createKidsMusic },
  photos,
  serverPlan: { follow: (listener) => onServerPlan(listener) },
  serverWrites: { follow: (listener) => onServerWrite(listener) },
  presence,
  friendStream: { open: openFriendStream },
  release,
  ids: { next: () => crypto.randomUUID() },
  exclusive: {
    run(name, action) {
      const locks = globalThis.navigator?.locks;
      return locks ? locks.request<void>(name, action) : action();
    },
  },
};
