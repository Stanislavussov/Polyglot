import type { Api } from "./api";
import type { LearnApi } from "./learn-api";
import type { LessonApi } from "./lesson-api";
import type { StreamHandlers } from "./news-stream";
import type { Store } from "./store";
import type { TalkApi } from "./talk-api";

// What the screens need from outside, by what it is for and never by who does it. Each app gives its own (the site in
// `platform/web-ports.ts`). A port, or a method of one, is added when a screen needs it, not before.

/** Which words to review: one dictionary, those never recalled yet, or the due ones recalled before; without any, whatever is due. */
export interface ReviewDeck {
  dictionary?: number;
  unlearnt?: boolean;
  learnt?: boolean;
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

/** The texts of the app, by language. */
export interface Texts {
  /** Always at hand, so that a page reads as text when nothing else could be loaded. */
  english: Readonly<Record<string, string>>;
  /** Empty for a language that has none. */
  load: (code: string) => Promise<Readonly<Record<string, string>>>;
  /** The app speaks this language now: for whoever reads it aloud. */
  speaks: (code: string) => void;
}

/** The pages of the app, by the addresses the site gives them. */
export interface Pages {
  /** Where the site stands, for a link that is sent to somebody. */
  origin: () => string;
  /** In place of this one, so that Back does not lead here again. */
  replace: (href: string) => void;
}

/** Fails when the learner's device does not allow it. */
export interface Clipboard {
  write: (text: string) => Promise<void>;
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
  storage: DeviceStorage;
  texts: Texts;
  pages: Pages;
  clipboard: Clipboard;
  serverPlan: ServerPlan;
  serverWrites: ServerWrites;
  presence: Presence;
  friendStream: FriendStream;
  release: Release;
  ids: Ids;
  exclusive: Exclusive;
}
