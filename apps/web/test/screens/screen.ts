import type { DetachedWindowAPI } from "happy-dom";
import { expect, onTestFinished, vi } from "vitest";
import { type App, type Component, createApp } from "vue";
import { fixtures, translateStream, withLazyDetails } from "../../scripts/visual-audit/fixtures.mjs";
import { changes, isControl, nameOf, outline, visible } from "./outline";

// Opens a page of the site as the browser does and works it from the outside: presses what is on it by its name, reads
// what is on it, and answers what it asks the server. It knows nothing of how the page is made, so the same scenario runs
// on a page before and after its code is rewritten; what draws the page is named only in `mount`.

type Answer = unknown | ((body: never, address: URL) => unknown);
export type Answers = Record<string, Answer>;

/** The server refuses. */
export class Refusal {
  constructor(
    readonly status: number,
    readonly body: unknown = {},
  ) {}
}
/** The network is gone. */
export const OFFLINE = Symbol("offline");
/** The answer comes only when the scenario says so. */
export class Late {
  readonly answered: Promise<unknown>;
  give!: (answer: unknown) => void;
  constructor() {
    this.answered = new Promise((resolve) => {
      this.give = resolve;
    });
  }
}

/** An answer that comes line by line, as the scenario gives them. */
export class Lines {
  readonly body: ReadableStream<Uint8Array>;
  give!: (...lines: object[]) => void;
  end!: () => void;
  constructor() {
    this.body = new ReadableStream({
      start: (to) => {
        this.give = (...lines) => {
          for (const line of lines) to.enqueue(new TextEncoder().encode(`${JSON.stringify(line)}\n`));
        };
        this.end = () => to.close();
      },
    });
  }
}

const NOW = new Date("2026-12-05T10:00:00Z");
const TICK_MS = 50;
const NDJSON = { "content-type": "application/x-ndjson" };

export interface Screen {
  press: (name: string, which?: number) => Promise<void>;
  type: (name: string, text: string) => Promise<void>;
  key: (key: string, on?: string) => Promise<void>;
  wait: (ms: number) => Promise<void>;
  /** Anything else, named for the snapshot. */
  act: (name: string, action: () => unknown) => Promise<void>;
  /** Later answers of the server, in place of the earlier ones. */
  answer: (answers: Answers) => void;
  has: (name: string) => boolean;
  /** All that was seen and sent, step by step; the scenario ends with it. */
  story: () => string;
}

function described(body: BodyInit | null | undefined): string {
  if (body === null || body === undefined) return "";
  return typeof body === "string" ? ` ${body}` : ` <${body instanceof Blob ? body.type : body.constructor.name}>`;
}

/** It says its own name, which is what is then heard of it. Read at once: a real body would come at a time of its own. */
const recordingOf = (name: string) =>
  ({
    ok: true,
    status: 200,
    arrayBuffer: async () => new TextEncoder().encode(name).buffer,
    blob: async () => new Blob([name]),
  }) as Response;

function fakeServer(answers: Answers, log: string[]): typeof fetch {
  return async (input, init = {}) => {
    const url = new URL(String(input instanceof Request ? input.url : input), window.location.origin);
    const method = init.method ?? "GET";
    const key = `${method} ${url.pathname.replace(/^\/api/, "")}`;
    // The zone is the machine's, not the scenario's.
    url.searchParams.delete("tz");
    log.push(`> ${key}${url.search}${described(init.body)}`);
    if (url.pathname.endsWith(".mp3") && !(key in answers)) return recordingOf(url.pathname);
    let answer = key in answers ? answers[key] : method === "GET" ? new Refusal(404) : null;
    const sent: unknown = typeof init.body === "string" ? JSON.parse(init.body) : init.body;
    if (typeof answer === "function") answer = answer(sent as never, url);
    if (answer instanceof Late) answer = await answer.answered;
    if (answer === OFFLINE) throw new TypeError("Failed to fetch");
    const headers = { "content-type": "application/json" };
    if (answer instanceof Refusal) return new Response(JSON.stringify(answer.body), { status: answer.status, headers });
    if (answer instanceof Blob) return new Response(answer);
    if (answer instanceof Lines) return new Response(answer.body, { headers: NDJSON });
    if (answer === null) return new Response(null, { status: 204 });
    if (key === "POST /translate" && new Headers(init.headers).get("accept")?.includes("application/x-ndjson")) {
      const lines = translateStream(answer).map(({ line }: { line: unknown }) => `${JSON.stringify(line)}\n`);
      return new Response(lines.join(""), { headers: NDJSON });
    }
    return new Response(JSON.stringify(answer), { headers });
  };
}

class FakeAudio extends EventTarget {
  static log: string[] = [];
  static last: FakeAudio | null = null;
  src: string;
  volume = 1;
  playbackRate = 1;
  currentTime = 0;
  duration = 1;
  paused = true;
  preload = "";
  loop = false;
  muted = false;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(src = "") {
    super();
    this.src = src;
  }
  play(): Promise<void> {
    this.paused = false;
    FakeAudio.last = this;
    FakeAudio.log.push("> sound");
    return Promise.resolve();
  }
  pause(): void {
    this.paused = true;
  }
  load(): void {}
  removeAttribute(): void {
    this.src = "";
  }
}

/** What sounds now has been heard to its end. */
export function soundOver(): void {
  if (FakeAudio.last) FakeAudio.last.paused = true;
  FakeAudio.last?.onended?.();
  FakeAudio.last?.dispatchEvent(new Event("ended"));
}

class Quiet {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): [] {
    return [];
  }
}

function prepareBrowser(answers: Answers, log: string[]): void {
  FakeAudio.log = log;
  vi.useFakeTimers({
    now: NOW,
    toFake: [
      "setTimeout",
      "clearTimeout",
      "setInterval",
      "clearInterval",
      "Date",
      "performance",
      "requestAnimationFrame",
      "cancelAnimationFrame",
    ],
  });
  let seed = 1;
  vi.spyOn(Math, "random").mockImplementation(() => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  });
  let ids = 0;
  vi.spyOn(crypto, "randomUUID").mockImplementation(() => `00000000-0000-0000-0000-${String(++ids).padStart(12, "0")}`);
  vi.stubGlobal("fetch", fakeServer(answers, log));
  vi.stubGlobal("Audio", FakeAudio);
  // As in a browser: without its name Vue takes it for a plain object, and wraps it.
  Object.defineProperty(AbortController.prototype, Symbol.toStringTag, {
    configurable: true,
    value: "AbortController",
  });
  vi.stubGlobal(
    "EventSource",
    class extends EventTarget {
      static CLOSED = 2;
      readyState = 0;
      close(): void {}
    },
  );
  vi.stubGlobal("ResizeObserver", Quiet);
  vi.stubGlobal("IntersectionObserver", Quiet);
  vi.stubGlobal("scrollTo", () => undefined);
  Element.prototype.scrollIntoView = function (this: Element) {
    log.push(`> scrolls to ${nameOf(this).slice(0, 40)}`);
  };
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => undefined;
  Element.prototype.releasePointerCapture = () => undefined;
  URL.createObjectURL = () => "blob:audit";
  URL.revokeObjectURL = () => undefined;
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: async (text: string) => void log.push(`> clipboard ${text}`) },
  });
  Object.defineProperty(navigator, "vibrate", { configurable: true, value: () => true });
  const go = (address: string | URL) => void log.push(`> leaves for ${address}`);
  vi.spyOn(window.location, "assign").mockImplementation(go);
  vi.spyOn(window.location, "replace").mockImplementation(go);
  vi.spyOn(window.location, "reload").mockImplementation(() => go("the same page"));
}

/** Every sound that begins, by the address of its recording; it is over in a second. */
class FakeAudioContext {
  readonly currentTime = 0;
  readonly sampleRate = 100;
  readonly destination = {};
  state = "running";
  async resume(): Promise<void> {}
  async suspend(): Promise<void> {}
  async close(): Promise<void> {}
  async decodeAudioData(recording: ArrayBuffer): Promise<object> {
    return { recording: new TextDecoder().decode(recording) };
  }
  createBuffer(_: number, length: number): object {
    return { getChannelData: () => new Float32Array(length) };
  }
  createBufferSource(): object {
    let end: ReturnType<typeof setTimeout> | undefined;
    const source = {
      buffer: null as { recording?: string } | null,
      onended: null as (() => void) | null,
      connect: <Node>(to: Node) => to,
      start() {
        if (!source.buffer?.recording) return;
        FakeAudio.log.push(`> plays ${source.buffer.recording}`);
        end = setTimeout(() => source.onended?.(), 1000);
      },
      stop: () => clearTimeout(end),
    };
    return source;
  }
  createGain = (): object => this.node({ gain: this.dial() });
  createBiquadFilter = (): object => this.node({ frequency: this.dial(), Q: this.dial(), type: "" });
  createOscillator = (): object => this.node({ frequency: this.dial(), start() {}, stop() {}, type: "" });
  private readonly node = (own: object): object => ({ ...own, connect: <Node>(to: Node) => to });
  private readonly dial = (): object => ({
    value: 0,
    setTargetAtTime() {},
    setValueAtTime() {},
    exponentialRampToValueAtTime() {},
  });
}
/** For a page whose sounds are mixed, with or without a Web Audio of its own. */
export const withAudioContext = (): void => void vi.stubGlobal("AudioContext", FakeAudioContext);

/** The one place that knows what draws the site. */
async function mount(page: string, host: Element): Promise<() => void> {
  // Every page is its own visit: nothing a module remembers comes from the scenario before.
  vi.resetModules();
  const own: Record<string, () => Promise<{ default: Component }>> = {
    login: () => import("../../src/components/LoginView.vue"),
    test: () => import("../../src/components/TestLinkView.vue"),
  };
  const { default: root } = await (own[page] ?? (() => import("../../src/components/AppShell.vue")))();
  const { createApp: create } = await import("vue");
  const app: App = (create as typeof createApp)(root, own[page] ? {} : { page });
  app.mount(host);
  return () => app.unmount();
}

export interface OpenOptions {
  /** Over the canned answers of the visual audit. */
  answers?: Answers;
  /** What the browser keeps from earlier visits. */
  kept?: Record<string, string>;
  before?: () => void;
  /** The menu and the bars around the page too; they are the same everywhere and have scenarios of their own. */
  whole?: boolean;
}

/** The audit's answers read the query alone, those of a scenario the whole address. */
const canned = (): Answers =>
  Object.fromEntries(
    Object.entries(withLazyDetails(fixtures(false, "en")) as Answers).map(([key, answer]) => [
      key,
      typeof answer === "function" ? (body: never, { searchParams }: URL) => answer(body, searchParams) : answer,
    ]),
  );

/** One page at a time, as in one tab. */
let leave: () => void = () => undefined;

/** `page` is the name in `PageName`, `address` where it stands. */
export async function openScreen(page: string, address: string, options: OpenOptions = {}): Promise<Screen> {
  leave();
  const log: string[] = [];
  const steps: string[] = [];
  const answers: Answers = { ...canned(), "GET /friends/live": null, ...options.answers };
  document.body.innerHTML = '<div id="app"></div>';
  localStorage.clear();
  sessionStorage.clear();
  for (const [key, value] of Object.entries(options.kept ?? {})) localStorage.setItem(key, value);
  (window as unknown as { happyDOM: DetachedWindowAPI }).happyDOM.setURL(`https://polyglot.test${address}`);
  prepareBrowser(answers, log);
  const onStandIn = ({ detail }: Event & { detail?: string }) => void log.push(detail ?? "");
  window.addEventListener("stand-in", onStandIn);
  options.before?.();

  const host = document.getElementById("app");
  if (!host) throw new Error("no host");
  let shown: string[] = [];
  const settle = async (ms = TICK_MS) => {
    await vi.advanceTimersByTimeAsync(ms);
    await vi.dynamicImportSettled();
    await vi.advanceTimersByTimeAsync(TICK_MS);
  };
  const parts = (): Element[] => {
    const main = document.querySelector("main");
    if (options.whole || !main) return [document.body];
    // Sheets, menus and messages stand beside the page.
    const beside = [...document.body.children, ...host.children].filter((one) => one !== host && !one.contains(main));
    return [main, ...beside];
  };
  const read = () => parts().flatMap(outline);
  // Where the keyboard is, when the page moved it: a press puts it on what was pressed.
  let focused: Element | null = document.body;
  const focusMoved = (): string[] => {
    const now = document.activeElement;
    if (now === focused) return [];
    focused = now;
    return [now && now !== document.body ? `focus ${nameOf(now).slice(0, 60) || now.tagName}` : "focus lost"];
  };
  const record = (title: string) => {
    const now = read();
    const seen = shown.length === 0 ? now : changes(shown, now);
    shown = now;
    steps.push([`== ${title}`, ...log.splice(0), ...seen, ...focusMoved()].join("\n"));
  };
  const find = (name: string, which = 0): HTMLElement => {
    const named = parts()
      .flatMap((part) => [...part.querySelectorAll("*")])
      .filter((one) => isControl(one) && visible(one));
    const exact = named.filter((one) => nameOf(one) === name);
    const found = (exact.length > 0 ? exact : named.filter((one) => nameOf(one).includes(name)))[which];
    if (!found) throw new Error(`No "${name}" (${which}) on the page:\n${read().join("\n")}`);
    return found as HTMLElement;
  };
  const act: Screen["act"] = async (title, action) => {
    await action();
    await settle();
    record(title);
  };

  const unmount = await mount(page, host);
  leave = () => {
    leave = () => undefined;
    unmount();
    window.removeEventListener("stand-in", onStandIn);
    for (const told of ["hidden", "visibilityState"]) Reflect.deleteProperty(document, told);
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  };
  onTestFinished(() => leave());
  await settle();
  record(`open ${address}`);

  return {
    act,
    press: (name, which = 0) =>
      act(`press ${name}${which ? ` (${which + 1})` : ""}`, () => {
        const target = find(name, which);
        // Menus open on the pointer going down, the rest on the click.
        for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup"])
          target.dispatchEvent(
            new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, pointerType: "mouse" }),
          );
        target.focus();
        focused = target;
        target.click();
      }),
    type: (name, text) =>
      act(`type ${JSON.stringify(text)} into ${name}`, () => {
        const field = find(name) as HTMLInputElement;
        field.focus();
        focused = field;
        field.value = text;
        field.dispatchEvent(new Event("input", { bubbles: true }));
        field.dispatchEvent(new Event("change", { bubbles: true }));
      }),
    key: (key, on) =>
      act(`key ${key}${on ? ` on ${on}` : ""}`, () => {
        const target = on ? find(on) : (document.activeElement ?? document.body);
        for (const type of ["keydown", "keyup"])
          target.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true }));
      }),
    wait: (ms) => act(`wait ${ms} ms`, () => vi.advanceTimersByTimeAsync(ms)),
    answer: (next) => void Object.assign(answers, next),
    has: (name) => read().some((line) => line.includes(name)),
    story: () => steps.join("\n\n"),
  };
}

/** The learner puts the page away, or comes back to it. */
export function putAway(hidden: boolean): void {
  Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
  Object.defineProperty(document, "visibilityState", { configurable: true, value: hidden ? "hidden" : "visible" });
  document.dispatchEvent(new Event("visibilitychange"));
}

export function expectStory(screen: Screen): void {
  expect(`\n${screen.story()}\n`).toMatchSnapshot();
}
