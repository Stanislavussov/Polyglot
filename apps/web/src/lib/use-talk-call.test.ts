/**
 * Spec — what a live call keeps of the learner's speech while the server is busy.
 *
 * A pause sends what was said so far. Learners often go on speaking before the answer is back:
 * 1. Speech that starts while a part is being sent is never thrown away. If the server says
 *    "wait", the learner simply goes on and the next part carries everything said meanwhile.
 * 2. If that speech also ended before the server said "wait", it is sent at once as a continuation.
 * 3. If the server answers while the learner is speaking again, the answer is not played or shown:
 *    the learner had not finished, and what they add goes to the same turn.
 * 4. Silence while a part is being sent is still forgotten, so the next turn starts clean.
 * 5. The tail of an answer the learner talked over never resets the microphone or fails the call.
 * 6. An answer begun over the tutor's last words is kept from its first word. Sound that has been
 *    going on for seconds under the tutor's voice is not an answer (it is noise or the tutor's
 *    own echo) and is forgotten as before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TalkEvent } from "./talk-transcript";

const TICK = 50;
const PRE_ROLL_MS = 340;

/** A microphone that remembers since when it has been keeping sound. */
const mic = {
  loud: 0,
  keptSince: 0,
  level: () => mic.loud,
  take: () => {
    const seconds = (performance.now() - mic.keptSince) / 1000;
    mic.keptSince = performance.now();
    return { wav: new Blob(), seconds };
  },
  drop: () => {
    mic.keptSince = Math.max(mic.keptSince, performance.now() - PRE_ROLL_MS);
  },
  close: () => undefined,
};

const player = {
  startedAt: null as number | null,
  idle: (): void => undefined,
  unlock: () => undefined,
  enqueue: vi.fn((audio: string | null) => {
    if (audio) player.startedAt ??= performance.now();
  }),
  stop: () => {
    player.startedAt = null;
  },
  playing: () => player.startedAt !== null,
  playingForMs: () => (player.startedAt === null ? null : performance.now() - player.startedAt),
  onIdle: (callback: () => void) => {
    player.idle = callback;
  },
  finish: () => {
    player.startedAt = null;
    player.idle();
  },
};

interface OpenStream {
  kind: "start" | "turn" | "reply" | "help";
  merge?: boolean;
  seconds?: number;
  emit: (event: TalkEvent) => void;
  close: () => void;
}
const streams: OpenStream[] = [];
let lastTaken = 0;

function open(kind: OpenStream["kind"], onEvent: (event: TalkEvent) => void, extra: Partial<OpenStream> = {}) {
  return new Promise<void>((resolve) => {
    streams.push({ kind, emit: onEvent, close: resolve, ...extra });
  });
}

vi.mock("./wav-recorder", () => ({
  startTalkMic: async () => ({
    ...mic,
    take: () => {
      const taken = mic.take();
      lastTaken = taken.seconds;
      return taken;
    },
  }),
}));
vi.mock("./talk-player", () => ({ createTalkPlayer: () => player }));
vi.mock("./talk-api", () => ({
  talkApi: {
    start: (_body: unknown, onEvent: (event: TalkEvent) => void) => open("start", onEvent),
    turn: (_id: string, _wav: Blob, flags: { merge: boolean }, onEvent: (event: TalkEvent) => void) =>
      open("turn", onEvent, { merge: flags.merge, seconds: lastTaken }),
    reply: (_id: string, onEvent: (event: TalkEvent) => void) => open("reply", onEvent),
    help: (_id: string, onEvent: (event: TalkEvent) => void) => open("help", onEvent),
    end: async () => ({}),
  },
}));

const { useTalkCall } = await import("./use-talk-call");

const timing = { pauseMs: 700, helpAfterMs: 8000, maxTurnSec: 60 };

async function pass(ms: number, loud: boolean): Promise<void> {
  mic.loud = loud ? 0.6 : 0;
  await vi.advanceTimersByTimeAsync(ms);
}

const SAY: TalkEvent = { type: "say", turnId: 1, text: "Hello! How are you?", audio: "AQID" };
const DONE: TalkEvent = { type: "done", remainingSec: 500, wrapUp: false };

/** A call past the tutor's greeting, with the learner's first part ("I think that") in flight. */
async function callWithPartInFlight() {
  const call = useTalkCall(timing, () => undefined);
  void call.start({ topic: null });
  await pass(TICK, false);
  const opening = streams.at(-1)!;
  opening.emit({ type: "session", id: "s1", lang: "en", topic: null, voice: "sarah", remainingSec: 600 });
  opening.emit(SAY);
  opening.emit(DONE);
  opening.close();
  await pass(2000, false);
  player.finish();
  expect(call.phase.value).toBe("listening");

  await pass(1000, true);
  await pass(700 + TICK, false);
  expect(call.phase.value).toBe("sending");
  const part = streams.at(-1)!;
  expect(part).toMatchObject({ kind: "turn", merge: false });
  return { call, part };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance"] });
  streams.length = 0;
  mic.loud = 0;
  mic.keptSince = 0;
  player.startedAt = null;
  player.enqueue.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("a live call while a part of the turn is being sent", () => {
  it("keeps what the learner goes on to say, through a short breath, when the server says wait", async () => {
    const { call, part } = await callWithPartInFlight();

    await pass(600, true);
    await pass(100, false);
    part.emit({ type: "heard", turnId: 2, text: "I think that" });
    part.emit({ type: "wait", reason: "trailing_connector" });
    part.close();
    await pass(TICK, false);
    expect(call.phase.value).toBe("speaking");

    await pass(400, true);
    await pass(1000, false);
    const next = streams.at(-1)!;
    expect(next).toMatchObject({ kind: "turn", merge: true });
    // 600 ms said while sending + the breath + 400 ms more + the pause that ended it.
    expect(next.seconds).toBeGreaterThan(2);
  });

  it("sends at once what was said and finished before the server said wait", async () => {
    const { part } = await callWithPartInFlight();

    await pass(600, true);
    await pass(1000, false);
    expect(streams.at(-1)).toBe(part);
    part.emit({ type: "heard", turnId: 2, text: "I think that" });
    part.emit({ type: "wait", reason: "trailing_connector" });
    part.close();
    await pass(TICK, false);

    const next = streams.at(-1)!;
    expect(next).toMatchObject({ kind: "turn", merge: true });
    expect(next.seconds).toBeGreaterThan(1.5);
  });

  it("does not play or show an answer that arrives while the learner is speaking again", async () => {
    const { call, part } = await callWithPartInFlight();

    await pass(600, true);
    part.emit({ type: "heard", turnId: 2, text: "I think that" });
    part.emit({ ...SAY, turnId: 3, text: "That is interesting." });
    part.emit({ ...SAY, turnId: 3, text: "Why do you think so?" });
    part.emit(DONE);
    part.close();
    await pass(400, true);

    expect(player.enqueue).toHaveBeenCalledTimes(1); // the greeting only
    expect(call.phase.value).toBe("speaking");
    expect(call.lines.value.map((line) => line.role)).toEqual(["assistant", "user"]);

    await pass(700 + TICK, false);
    const next = streams.at(-1)!;
    expect(next).toMatchObject({ kind: "turn", merge: true });
    expect(next.seconds).toBeGreaterThan(1.5);
  });

  it("forgets silence, so the answer plays and the next turn starts clean", async () => {
    const { call, part } = await callWithPartInFlight();

    await pass(1500, false);
    part.emit({ type: "heard", turnId: 2, text: "I think so." });
    part.emit({ ...SAY, turnId: 3 });
    part.emit(DONE);
    part.close();
    await pass(TICK, false);
    expect(call.phase.value).toBe("tutor");
    expect(player.enqueue).toHaveBeenCalledTimes(2);

    await pass(3000, false);
    player.finish();
    await pass(1000, true);
    await pass(700 + TICK, false);
    const next = streams.at(-1)!;
    expect(next).toMatchObject({ kind: "turn", merge: false });
    expect(next.seconds).toBeLessThan(2.5);
  });
});

describe("an answer the learner talked over", () => {
  it("cannot reset the microphone or fail the call with its tail", async () => {
    const { call, part } = await callWithPartInFlight();
    await pass(300, false);
    part.emit({ type: "heard", turnId: 2, text: "I think so." });
    part.emit({ ...SAY, turnId: 3 });
    await pass(300, false);
    expect(call.phase.value).toBe("tutor");

    await pass(400, true);
    expect(call.phase.value).toBe("speaking");
    part.emit(DONE);
    part.emit({ type: "error", code: "talk_failed" });
    part.close();
    await pass(400, true);
    expect(call.phase.value).toBe("speaking");
    expect(call.remainingSec.value).toBe(500);

    await pass(700 + TICK, false);
    const next = streams.at(-1)!;
    expect(next).toMatchObject({ kind: "turn", merge: true });
    // Everything since the learner cut in: nothing was dropped when the old answer finished.
    expect(next.seconds).toBeGreaterThan(1.4);
  });
});

describe("an answer begun over the tutor's last words", () => {
  async function tutorSpeaking() {
    const { call, part } = await callWithPartInFlight();
    part.emit({ type: "heard", turnId: 2, text: "I think so." });
    part.emit({ ...SAY, turnId: 3 });
    part.emit(DONE);
    part.close();
    await pass(TICK, false);
    expect(call.phase.value).toBe("tutor");
    return call;
  }

  it("is kept from its first word", async () => {
    const call = await tutorSpeaking();
    await pass(2000, false);
    await pass(800, true);
    player.finish();
    expect(call.phase.value).toBe("speaking");

    await pass(500, true);
    await pass(700 + TICK, false);
    const next = streams.at(-1)!;
    expect(next).toMatchObject({ kind: "turn", merge: false });
    // 800 ms over the tutor + 500 ms after + the pause.
    expect(next.seconds).toBeGreaterThan(2);
  });

  it("is not made of sound that ran for seconds under the tutor's voice", async () => {
    const call = await tutorSpeaking();
    await pass(1500, false);
    await pass(4000, true);
    player.finish();
    expect(call.phase.value).toBe("listening");
  });
});
