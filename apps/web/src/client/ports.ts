import type { LockBook, LockLang } from "@polyglot/core/lock-books";
import type { EmojiWords } from "../lib/emoji-set";
import type { Picture } from "../lib/photo-image";
import type { PlacedWord } from "../lib/photo-selection";
import type { Api } from "./api";
import type {
  BrowserExtension,
  Connection,
  Device,
  Installer,
  Passkeys,
  PushChannel,
  Screenshots,
  SignInDoors,
  Updates,
} from "./device-ports";
import type { GameBooks, GameSounds, GameStages, KidsSounds, Radios } from "./game-ports";
import type { LearnApi } from "./learn-api";
import type { LessonApi } from "./lesson-api";
import type { StreamHandlers } from "./news-stream";
import type { Store } from "./store";
import type { TalkApi } from "./talk-api";
import type { Attention, CallMicrophone, LessonEars, TutorVoices } from "./voice-ports";

// What the screens need from outside, by what it is for and never by who does it. Each app gives its own (the site in
// `platform/web-ports.ts`). A port, or a method of one, is added when a screen needs it, not before.

/** Which words to review: one dictionary, those never recalled yet, or the due ones recalled before; without any, whatever is due. */
export interface ReviewDeck {
  dictionary?: number;
  unlearnt?: boolean;
  learnt?: boolean;
  /** Of the day's plan: its words are of one language. */
  lang?: string;
  /** A day gone by on the Path, `YYYY-MM-DD`, in `lang`. */
  day?: string;
}

export interface StreamOptions {
  signal?: AbortSignal;
  /** A lost session leads to signing in, and not to an error on the page. */
  signsIn?: boolean;
}

/** The way to the server and back. Whatever it refuses fails with `ApiError`. The addresses are written in `api.ts`. */
export interface Server {
  /** `keepalive`: it is sent even if the learner leaves the page the next moment. */
  request: <T>(method: string, path: string, body?: unknown, options?: { keepalive?: boolean }) => Promise<T>;
  /** Hands over each line as it comes, until `onLine` says true. A server that answered in one piece: that answer. */
  stream: <Line, Whole>(
    path: string,
    body: Blob | object,
    onLine: (line: Line) => unknown,
    options?: StreamOptions,
  ) => Promise<Whole | undefined>;
  sound: (path: string, body?: unknown) => Promise<Blob>;
  upload: <T>(path: string, type: string, file: Blob) => Promise<T>;
}

/** A request by its address: for the outbox, whose parcels outlive the code that made them. */
export interface Requests {
  send: (path: string, body: Record<string, unknown>) => Promise<void>;
}

export interface Haptics {
  play: (event: "tick" | "tap" | "success" | "error") => void;
}

export interface Clock {
  /** Milliseconds that only go forward; not the time of day. */
  now: () => number;
}

/** Kept on this device until midnight. */
export interface TodayStorage {
  read: <T>(key: string) => T | null;
  /** Null forgets it. */
  write: <T>(key: string, value: T | null) => void;
}

/** Kept on this device for good. It never throws: with the storage off nothing is found and `set` says false. */
export interface DeviceStorage {
  get: (key: string) => string | null;
  /** Null forgets it. True when it was kept. */
  set: (key: string, value: string | null) => boolean;
}

export interface WholeStorage extends DeviceStorage {
  /** Of all that is kept. */
  keys: () => string[];
}

/** The texts of the app, by language. */
export interface Texts {
  /** Always at hand, so that a page reads as text when nothing else could be loaded. */
  english: Readonly<Record<string, string>>;
  /** Empty for a language that has none. */
  load: (code: string) => Promise<Readonly<Record<string, string>>>;
  /** The app speaks this language now: for whoever reads it aloud. */
  speaks: (code: string) => void;
  /** The language of the learner's device: a guess, for whoever is not known yet. */
  ofDevice: () => string;
  /** All of them, the one the learner likes most first. */
  allOfDevice: () => readonly string[];
  /** What the emoji are called; null for a language that has no such list. */
  emojiWords: (code: string) => Promise<EmojiWords | null>;
}

/** The pages of the app, by the addresses the site gives them. */
export interface Pages {
  /** Where the site stands, for a link that is sent to somebody. */
  origin: () => string;
  /** In place of this one, so that Back does not lead here again. */
  replace: (href: string) => void;
  /** Away from this one, also to somebody else's site. */
  go: (href: string) => void;
}

/** Reading and writing fail when the learner's device does not allow it. */
export interface Clipboard {
  write: (text: string) => Promise<void>;
  /** There is a way to read it at all. */
  readable: () => boolean;
  read: () => Promise<string>;
}

export interface Recording {
  /** What was said, as a WAV. */
  stop: () => Promise<Blob>;
  cancel: () => void;
  /** How loud it is now, 0 (silence) to 1. */
  level: () => number;
}

/** The learner's voice. `start` fails without their leave. */
export interface Recorder {
  available: () => boolean;
  start: () => Promise<Recording>;
}

export interface Player {
  /** Resolves when it begins to sound. */
  play: (sound: Blob) => Promise<void>;
}

/** One sound after another from the same place, which a phone lets sound once a tap has. */
export interface Speaker {
  /** Inside a tap, and silent: iOS plays later only what a finger first started. */
  unlock: () => void;
  /** Resolves when it begins to sound, rejects when it may not. `onOver`: its end, however it came. */
  play: (sound: Blob, onOver: () => void) => Promise<void>;
  stop: () => void;
}

export interface Speakers {
  open: () => Speaker;
}

/** "system": as the device has it. */
export type ThemeChoice = "system" | "light" | "dark";

/** The look of the whole app on this device. */
export interface Look {
  theme: () => ThemeChoice;
  /** Puts it on, and keeps it. */
  wear: (theme: ThemeChoice) => void;
  deviceIsDark: () => boolean;
  /** The learner asked their device for less motion. */
  deviceIsCalm: () => boolean;
}

/** The riddles of "Crack the code", a book for each language: too large to come with the app at once. */
export interface LockLibrary {
  read: (lang: LockLang) => Promise<LockBook>;
}

/** A photo upright, no larger than it has to be, and without the place and device a camera writes into it. */
export interface Photo extends Picture {
  jpeg: Blob;
  /** To show it by. */
  url: string;
  /** Every printed word and where it is, read on the learner's device. */
  printed: (lang: string) => Promise<PlacedWord[]>;
}

export interface Photos {
  /** Fails for a file that is no photo. */
  open: (file: Blob) => Promise<Photo>;
}

/** The plan the server names with every answer. */
export interface ServerPlan {
  follow: (listener: (plan: string) => void) => void;
}

/** What the server was asked to change, once it has. */
export interface ServerWrites {
  follow: (listener: (method: string, path: string) => void) => void;
}

/** Whether the learner looks at this page. */
export interface Presence {
  here: () => boolean;
  /** Goes on until the returned function is called. */
  follow: (listener: (here: boolean) => void) => () => void;
  /** Back on a page that was put away whole and has slept since: no request of it was answered meanwhile. */
  onReturn: (listener: () => void) => () => void;
}

/** The server's stream of what happens between friends. */
export interface FriendStream {
  open: (handlers: StreamHandlers) => () => void;
}

/** The version of the app itself. */
export interface Release extends Store<{ required: boolean }> {
  /** Loads the newest one whatever this device has saved. Throws with no connection, leaving the saved one alone. */
  update: () => Promise<void>;
}

export interface Ids {
  next: () => string;
}

/** One at a time over everything of this app that is open on the device, all tabs included. */
export interface Exclusive {
  run: (name: string, action: () => Promise<void>) => Promise<void>;
}

export interface Ports {
  api: Api;
  learnApi: LearnApi;
  talkApi: TalkApi;
  lessonApi: LessonApi;
  requests: Requests;
  haptics: Haptics;
  clock: Clock;
  today: TodayStorage;
  storage: WholeStorage;
  /** The same, but only until the learner closes the app. */
  visit: WholeStorage;
  texts: Texts;
  pages: Pages;
  clipboard: Clipboard;
  recorder: Recorder;
  player: Player;
  speakers: Speakers;
  callMicrophone: CallMicrophone;
  tutorVoices: TutorVoices;
  lessonEars: LessonEars;
  attention: Attention;
  look: Look;
  lockLibrary: LockLibrary;
  gameBooks: GameBooks;
  gameSounds: GameSounds;
  gameStages: GameStages;
  radios: Radios;
  kidsSounds: KidsSounds;
  photos: Photos;
  serverPlan: ServerPlan;
  serverWrites: ServerWrites;
  presence: Presence;
  friendStream: FriendStream;
  release: Release;
  ids: Ids;
  exclusive: Exclusive;
  screenshots: Screenshots;
  extension: BrowserExtension;
  device: Device;
  passkeys: Passkeys;
  signInDoors: SignInDoors;
  pushChannel: PushChannel;
  installer: Installer;
  updates: Updates;
  connection: Connection;
}
