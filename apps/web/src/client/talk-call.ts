import { isApiError } from "../lib/api-error";
import { applyTalkEvent, dropLastTutorLine, type TalkEvent, type TalkLine } from "../lib/talk-transcript";
import type { TalkDetail } from "../lib/talk-types";
import {
  adaptPatience,
  holdMs,
  initialVad,
  interruptThreshold,
  noiseFloor,
  VAD_DEFAULTS,
  vadStep,
  voiceThreshold,
} from "../lib/turn-taking";
import type { Clock } from "./ports";
import { createStore, type Store } from "./store";
import type { TalkApi } from "./talk-api";
import type { CallMicrophone, OpenMicrophone, TutorVoices } from "./voice-ports";

export type CallPhase =
  | "connecting"
  | "tutor"
  | "listening"
  | "speaking"
  | "sending"
  | "thinking"
  | "failed"
  | "ending"
  | "reviewFailed";

export interface CallTiming {
  pauseMs: number;
  helpAfterMs: number;
  maxTurnSec: number;
}

const TICK_MS = 50;
// Speaking over the tutor this soon means the learner had not finished: the tutor stops and listens.
const BARGE_IN_MS = 1000;
// Later than that it is an interruption. The tutor falls silent at the first sound, but only this much
// voice takes the turn: a cough or an "mm-hm" is shorter, and the tutor then goes on where it stopped.
const INTERRUPT_MS = 500;
const RESUME_AFTER_MS = 400;
const FALSE_ALARM_MARGIN = 0.1;
// Shorter than this is a breath or a click, not a turn worth a transcription.
const MIN_TURN_SEC = 0.35;
// An answer begun over the tutor's last words. Sound running longer than this under the tutor's
// voice is noise or the tutor's own echo, and would be sent as a turn nobody said.
const EARLY_ANSWER_MS = 3000;

export interface TalkCallState {
  phase: CallPhase;
  /** The learner may still be thinking, so the screen goes on showing "listening". */
  settling: boolean;
  lines: readonly TalkLine[];
  /** What was said is not written out yet. */
  pending: boolean;
  pushToTalk: boolean;
  errorCode: string | null;
  connected: boolean;
}

/** Until the silence is long enough to mean "finished", a part on its way still counts as speaking. */
export const shownPhase = ({ phase, settling }: TalkCallState): CallPhase =>
  phase === "sending" && settling ? "speaking" : phase;

export interface TalkCall extends Store<TalkCallState> {
  /** How loud the learner is; nothing while the tutor speaks. */
  level: () => number;
  /** Inside the tap that starts the call: the microphone and the sound both need it. Rejects without a microphone. */
  start: (about: TalkAbout) => Promise<void>;
  setPushToTalk: (on: boolean) => void;
  /** "I'm done": answer now, whatever the pause says. */
  finishTurn: () => void;
  retry: () => void;
  holdStart: () => void;
  holdEnd: () => void;
  end: () => Promise<void>;
  /** Leaving mid-call still ends it. */
  stop: () => void;
}

export interface TalkAbout {
  topic: string | null;
  tone?: string | null;
  voice?: string;
  lang?: string;
}

/**
 * One live call: the open microphone, the learner's turns cut by pauses, the tutor's voice and
 * the transcript. The server decides whether a turn is finished; this side only cuts speech.
 */
export function createTalkCall(
  ports: {
    talkApi: Pick<TalkApi, "end" | "help" | "reply" | "start" | "turn">;
    clock: Clock;
    callMicrophone: Pick<CallMicrophone, "open">;
    tutorVoices: TutorVoices;
  },
  timing: CallTiming,
  onReview: (detail: TalkDetail) => void,
): TalkCall {
  const { talkApi, clock, callMicrophone, tutorVoices } = ports;
  const { get, set, subscribe } = createStore<TalkCallState>({
    phase: "connecting",
    settling: false,
    lines: [],
    pending: false,
    pushToTalk: false,
    errorCode: null,
    connected: false,
  });

  const player = tutorVoices.open();
  let mic: OpenMicrophone | null = null;
  let sessionId: string | null = null;
  let vad = initialVad();
  let floor = 0;
  let falseAlarmMargin = 0;
  let patienceMs = 0;
  let mergeNext = false;
  let replyDone = true;
  let wrapUp = false;
  let waitingSince: number | null = null;
  let helpAsked = false;
  let speakingSince: number | null = null;
  // The learner went on speaking while their last part was still on its way to the server.
  let wentOn = false;
  // Numbers are never reused: a call goes back to an earlier one when an interruption was a false alarm.
  let issued = 0;
  let generation = 0;
  let tutorSince = 0;
  /** When the learner's voice was last heard before the part in flight; null = nothing to wait for. */
  let quietSince: number | null = null;
  let mayGoOn = false;
  let doneAsked = false;
  /** The reply that is ready before the learner has been silent long enough to have finished. */
  let held: TalkEvent[] = [];
  /** The reply the learner cut into, kept until their words are known to be words. */
  let interrupted: { generation: number; done: boolean; wrapUp: boolean } | null = null;
  /** Replies whose voice was cut off: the rest of their text is still shown. */
  const textOnly = new Set<number>();
  let timer: ReturnType<typeof setInterval> | undefined;

  function newGeneration(): number {
    generation = ++issued;
    return generation;
  }

  function silentLongEnough(now: number): boolean {
    if (quietSince === null || doneAsked) return true;
    return vad.voiceSince === null && now - quietSince >= holdMs(mayGoOn, patienceMs);
  }

  /** The reply answers half a thought: it is never heard, and what follows joins the same turn. */
  function discardReply(): void {
    newGeneration();
    held = [];
    replyDone = true;
    patienceMs = adaptPatience(patienceMs, "tooEarly");
    carryOn();
  }

  function releaseHeld(): void {
    const events = held;
    held = [];
    quietSince = null;
    set({ settling: false });
    for (const event of events) apply(event, generation);
  }

  /** The learner takes the floor from the tutor: the voice stops, the text is still written out. */
  function interrupt(since: number): void {
    textOnly.add(generation);
    interrupted = { generation, done: replyDone, wrapUp };
    newGeneration();
    replyDone = true;
    mergeNext = false;
    speakingSince = since;
    set({ phase: "speaking" });
  }

  function silenceInterrupted(): void {
    interrupted = null;
    player.stop();
  }

  /** What stopped the tutor was noise or the tutor's own echo: go on from the same word. */
  function resumeTutor(): void {
    if (!interrupted) return;
    generation = interrupted.generation;
    textOnly.delete(generation);
    replyDone = interrupted.done;
    wrapUp = interrupted.wrapUp;
    interrupted = null;
    falseAlarmMargin += FALSE_ALARM_MARGIN;
    vad = initialVad();
    speakingSince = null;
    set({ phase: "tutor" });
    player.resume();
    if (!player.playing()) afterTutor();
  }

  const level = () => (get().phase === "tutor" ? 0 : (mic?.level() ?? 0));

  /** Speech that began while a part was in flight belongs to the same turn: go on with it, or send it. */
  function carryOn(merge = true): void {
    if (!wentOn) return;
    wentOn = false;
    set({ settling: false });
    mergeNext = merge;
    if (vad.phase === "speech") {
      speakingSince = vad.voiceSince ?? clock.now();
      set({ phase: "speaking" });
    } else {
      send(false);
    }
  }

  function apply(event: TalkEvent, from: number): void {
    if (from !== generation) {
      // A reply the learner talked over keeps streaming for a moment. Its voice is dropped, and its
      // end must not touch the call: "done" would reset the microphone under the learner's words.
      const cutOff = textOnly.has(from);
      if (event.type === "mistakes" || event.type === "corrected" || (cutOff && event.type === "say")) {
        set({ lines: applyTalkEvent(get().lines, event) });
      }
      if (interrupted?.generation === from) {
        if (event.type === "say") player.enqueue(event.audio);
        if (event.type === "done" || event.type === "error") {
          interrupted.done = true;
          interrupted.wrapUp = event.type === "done" && event.wrapUp;
        }
      }
      return;
    }
    if (event.type === "session") {
      sessionId = event.id;
      set({ connected: true });
      return;
    }
    if (event.type === "may_go_on") {
      mayGoOn = true;
      return;
    }
    if (event.type === "heard") {
      set({ pending: false });
      if (interrupted) silenceInterrupted();
    }
    if (event.type === "wait" && event.reason === "silence") {
      set({ pending: false, settling: false });
      replyDone = true;
      // Nothing was said, so there is no turn to go on with: merging would delete the tutor's question.
      mergeNext = false;
      if (wentOn) carryOn(false);
      else if (interrupted) resumeTutor();
      else listen();
      return;
    }
    if (event.type === "wait") {
      set({ settling: false, phase: "thinking" });
      mergeNext = true;
      if (doneAsked && !wentOn) {
        finishTurn();
        return;
      }
      waitingSince = clock.now();
      helpAsked = false;
      carryOn();
      return;
    }
    if (event.type === "say") {
      if (wentOn) {
        discardReply();
        return;
      }
      if (get().phase === "speaking") {
        // The offer of help came after the learner had found the word: they are not talked over.
        newGeneration();
        replyDone = true;
        mergeNext = true;
        return;
      }
      if (held.length > 0 || !silentLongEnough(clock.now())) {
        held.push(event);
        return;
      }
      quietSince = null;
      set({ settling: false });
      if (get().phase !== "tutor") tutorSince = clock.now();
      set({ phase: "tutor" });
      player.enqueue(event.audio);
    }
    if (event.type === "done") {
      if (held.length > 0) {
        held.push(event);
        return;
      }
      wrapUp = event.wrapUp;
      patienceMs = adaptPatience(patienceMs, "answered");
      replyDone = true;
      if (!player.playing()) afterTutor();
      return;
    }
    if (event.type === "error") {
      fail(event.code);
      return;
    }
    set({ lines: applyTalkEvent(get().lines, event) });
  }

  function fail(code: string): void {
    set({ pending: false, settling: false });
    held = [];
    if (interrupted) silenceInterrupted();
    set({ errorCode: code, phase: "failed" });
  }

  async function run(request: (onEvent: (event: TalkEvent) => void) => Promise<void>): Promise<void> {
    const from = newGeneration();
    replyDone = false;
    try {
      await request((event) => apply(event, from));
    } catch (err) {
      if (from === generation) fail(isApiError(err) ? (err.code ?? "talk_failed") : "talk_failed");
    }
  }

  function listen(): void {
    player.stop();
    mic?.drop();
    vad = initialVad();
    speakingSince = null;
    set({ phase: "listening" });
  }

  function afterTutor(): void {
    if (!replyDone || get().phase === "failed" || get().phase === "ending") return;
    if (wrapUp) {
      void end();
      return;
    }
    const since = vad.phase === "speech" ? vad.voiceSince : null;
    if (since !== null && !get().pushToTalk && clock.now() - since < EARLY_ANSWER_MS) {
      player.stop();
      speakingSince = since;
      set({ phase: "speaking" });
    } else {
      listen();
    }
  }
  player.onIdle(afterTutor);

  function send(final: boolean): void {
    if (!mic || !sessionId) return;
    const taken = mic.take();
    const lastVoiceAt = vad.lastVoiceAt;
    vad = initialVad();
    speakingSince = null;
    if (!taken || taken.seconds < MIN_TURN_SEC) {
      if (interrupted) {
        resumeTutor();
        return;
      }
      set({ phase: mergeNext ? "thinking" : "listening" });
      return;
    }
    const merge = mergeNext;
    mergeNext = false;
    wentOn = false;
    waitingSince = null;
    held = [];
    mayGoOn = false;
    doneAsked = final;
    quietSince = final ? null : lastVoiceAt;
    set({ settling: !final, phase: "sending", pending: true });
    const over = interrupted !== null;
    const id = sessionId;
    void run((onEvent) => talkApi.turn(id, taken.wav, { merge, final, over }, onEvent));
  }

  function tick(): void {
    if (!mic) return;
    const now = clock.now();
    const { pauseMs } = timing;
    const loud = mic.level();
    if (get().phase === "tutor") {
      const step = vadStep(vad, loud, now, {
        pauseMs,
        threshold: interruptThreshold(floor, falseAlarmMargin),
        minSpeechMs: VAD_DEFAULTS.minSpeechMs,
      });
      vad = step.state;
      if (get().pushToTalk) {
        player.resume();
        mic.drop();
        return;
      }
      if (step.event === "start" && now - tutorSince < BARGE_IN_MS) {
        player.stop();
        newGeneration();
        patienceMs = adaptPatience(patienceMs, "tooEarly");
        set({ lines: dropLastTutorLine(get().lines) });
        mergeNext = true;
        replyDone = true;
        speakingSince = now;
        set({ phase: "speaking" });
        return;
      }
      if (step.event === "start") player.pause();
      if (vad.phase === "speech" && vad.voiceSince !== null) {
        if (vad.lastVoiceAt - vad.voiceSince >= INTERRUPT_MS) {
          interrupt(vad.voiceSince);
          return;
        }
        if (now - vad.lastVoiceAt >= RESUME_AFTER_MS) {
          vad = initialVad();
          player.resume();
        }
      }
      if (vad.phase === "quiet") mic.drop();
      return;
    }
    floor = noiseFloor(floor, loud, TICK_MS);
    if (get().phase === "sending" && get().settling && silentLongEnough(now)) set({ settling: false });
    if (get().pushToTalk) {
      if (held.length > 0) releaseHeld();
      return;
    }
    const options = { pauseMs, threshold: voiceThreshold(floor), minSpeechMs: VAD_DEFAULTS.minSpeechMs };
    if (get().phase === "sending") {
      const step = vadStep(vad, loud, now, options);
      vad = step.state;
      if (step.event === "start") {
        wentOn = true;
        set({ settling: true });
        if (held.length > 0) {
          discardReply();
          return;
        }
      }
      if (held.length > 0 && silentLongEnough(now)) {
        releaseHeld();
        return;
      }
      if (!wentOn && vad.phase === "quiet") mic.drop();
      return;
    }
    if (!["listening", "speaking", "thinking"].includes(get().phase)) return;
    const step = vadStep(vad, loud, now, options);
    vad = step.state;
    if (step.event === "start") {
      set({ phase: "speaking" });
      speakingSince = now;
    } else if (step.event === "end") {
      send(false);
      return;
    } else if (vad.phase === "quiet" && vad.voiceSince === null) {
      mic.drop();
    }
    // Under the server's cap: a very long turn is sent in parts rather than refused.
    if (get().phase === "speaking" && speakingSince !== null && now - speakingSince > (timing.maxTurnSec - 2) * 1000) {
      send(false);
      return;
    }
    if (get().phase === "thinking" && !helpAsked && waitingSince !== null && now - waitingSince > timing.helpAfterMs) {
      helpAsked = true;
      quietSince = null;
      const id = sessionId;
      if (id) void run((onEvent) => talkApi.help(id, onEvent));
    }
  }

  async function start(body: TalkAbout): Promise<void> {
    player.unlock();
    mic = await callMicrophone.open();
    timer = setInterval(tick, TICK_MS);
    set({ phase: "connecting" });
    await run((onEvent) => talkApi.start(body, onEvent));
  }

  function finishTurn(): void {
    if (get().phase === "speaking") send(true);
    else if (get().phase === "sending") {
      doneAsked = true;
      set({ settling: false });
      if (held.length > 0) releaseHeld();
    } else if (get().phase === "thinking" && sessionId) {
      const id = sessionId;
      mergeNext = false;
      wentOn = false;
      waitingSince = null;
      quietSince = null;
      set({ phase: "sending" });
      void run((onEvent) => talkApi.reply(id, onEvent));
    }
  }

  function retry(): void {
    const id = sessionId;
    if (!id) return;
    set({ errorCode: null });
    quietSince = null;
    set({ phase: "sending" });
    void run(async (onEvent) => {
      await talkApi.reply(id, (event) => {
        // Nothing left to answer: the failure was in the opening or a help line, so just listen.
        if (event.type === "error" && event.code === "nothing_to_answer") listen();
        else onEvent(event);
      });
    });
  }

  function holdStart(): void {
    if (!mic || !["listening", "thinking", "tutor"].includes(get().phase)) return;
    if (get().phase === "tutor") {
      interrupt(clock.now());
      silenceInterrupted();
    } else {
      newGeneration();
      replyDone = true;
    }
    mic.drop();
    speakingSince = clock.now();
    set({ phase: "speaking" });
  }

  function holdEnd(): void {
    if (get().phase === "speaking") send(true);
  }

  function release(): void {
    clearInterval(timer);
    mic?.close();
    mic = null;
    player.stop();
  }

  async function end(): Promise<void> {
    if (get().phase === "ending") return;
    release();
    if (!sessionId) return;
    set({ phase: "ending" });
    try {
      onReview(await talkApi.end(sessionId));
    } catch {
      set({ phase: "reviewFailed" });
    }
  }

  return {
    get,
    subscribe,
    level,
    start,
    setPushToTalk: (on) => set({ pushToTalk: on }),
    finishTurn,
    retry,
    holdStart,
    holdEnd,
    end,
    stop() {
      const live = sessionId && get().phase !== "ending" && get().phase !== "reviewFailed";
      release();
      // The review is written then, or the next time the talk is opened.
      if (live && sessionId) void talkApi.end(sessionId).catch(() => undefined);
    },
  };
}
