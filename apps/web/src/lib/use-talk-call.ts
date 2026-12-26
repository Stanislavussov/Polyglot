import { onBeforeUnmount, ref, shallowRef } from "vue";
import { ApiError } from "../platform/api";
import { talkApi } from "../platform/talk-api";
import { createTalkPlayer } from "./talk-player";
import { applyTalkEvent, dropLastTutorLine, type TalkEvent, type TalkLine } from "./talk-transcript";
import type { TalkDetail } from "./talk-types";
import {
  adaptPatience,
  holdMs,
  initialVad,
  interruptThreshold,
  noiseFloor,
  VAD_DEFAULTS,
  vadStep,
  voiceThreshold,
} from "./turn-taking";
import { startTalkMic, type TalkMic } from "./wav-recorder";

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

/**
 * One live call: the open mic, the learner's turns cut by pauses, the tutor's voice queue and
 * the transcript. The server decides whether a turn is finished; the browser only cuts speech.
 */
export function useTalkCall(timing: CallTiming, onReview: (detail: TalkDetail) => void) {
  const phase = ref<CallPhase>("connecting");
  const lines = shallowRef<TalkLine[]>([]);
  const pending = ref(false);
  const pushToTalk = ref(false);
  const errorCode = ref<string | null>(null);
  const connected = ref(false);

  const player = createTalkPlayer();
  let mic: TalkMic | null = null;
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
  /** The learner may still be thinking, so the screen goes on showing "listening". */
  const settling = ref(false);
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
    settling.value = false;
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
    phase.value = "speaking";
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
    phase.value = "tutor";
    player.resume();
    if (!player.playing()) afterTutor();
  }

  const level = () => (phase.value === "tutor" ? 0 : (mic?.level() ?? 0));

  /** Speech that began while a part was in flight belongs to the same turn: go on with it, or send it. */
  function carryOn(merge = true): void {
    if (!wentOn) return;
    wentOn = false;
    settling.value = false;
    mergeNext = merge;
    if (vad.phase === "speech") {
      speakingSince = vad.voiceSince ?? performance.now();
      phase.value = "speaking";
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
        lines.value = applyTalkEvent(lines.value, event);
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
      connected.value = true;
      return;
    }
    if (event.type === "may_go_on") {
      mayGoOn = true;
      return;
    }
    if (event.type === "heard") {
      pending.value = false;
      if (interrupted) silenceInterrupted();
    }
    if (event.type === "wait" && event.reason === "silence") {
      pending.value = false;
      settling.value = false;
      replyDone = true;
      // Nothing was said, so there is no turn to go on with: merging would delete the tutor's question.
      mergeNext = false;
      if (wentOn) carryOn(false);
      else if (interrupted) resumeTutor();
      else listen();
      return;
    }
    if (event.type === "wait") {
      settling.value = false;
      phase.value = "thinking";
      mergeNext = true;
      if (doneAsked && !wentOn) {
        finishTurn();
        return;
      }
      waitingSince = performance.now();
      helpAsked = false;
      carryOn();
      return;
    }
    if (event.type === "say") {
      if (wentOn) {
        discardReply();
        return;
      }
      if (phase.value === "speaking") {
        // The offer of help came after the learner had found the word: they are not talked over.
        newGeneration();
        replyDone = true;
        mergeNext = true;
        return;
      }
      if (held.length > 0 || !silentLongEnough(performance.now())) {
        held.push(event);
        return;
      }
      quietSince = null;
      settling.value = false;
      if (phase.value !== "tutor") tutorSince = performance.now();
      phase.value = "tutor";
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
    lines.value = applyTalkEvent(lines.value, event);
  }

  function fail(code: string): void {
    pending.value = false;
    settling.value = false;
    held = [];
    if (interrupted) silenceInterrupted();
    errorCode.value = code;
    phase.value = "failed";
  }

  async function run(request: (onEvent: (event: TalkEvent) => void) => Promise<void>): Promise<void> {
    const from = newGeneration();
    replyDone = false;
    try {
      await request((event) => apply(event, from));
    } catch (err) {
      if (from === generation) fail(err instanceof ApiError ? (err.code ?? "talk_failed") : "talk_failed");
    }
  }

  function listen(): void {
    player.stop();
    mic?.drop();
    vad = initialVad();
    speakingSince = null;
    phase.value = "listening";
  }

  function afterTutor(): void {
    if (!replyDone || phase.value === "failed" || phase.value === "ending") return;
    if (wrapUp) {
      void end();
      return;
    }
    const since = vad.phase === "speech" ? vad.voiceSince : null;
    if (since !== null && !pushToTalk.value && performance.now() - since < EARLY_ANSWER_MS) {
      player.stop();
      speakingSince = since;
      phase.value = "speaking";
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
      phase.value = mergeNext ? "thinking" : "listening";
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
    settling.value = !final;
    phase.value = "sending";
    pending.value = true;
    const over = interrupted !== null;
    const id = sessionId;
    void run((onEvent) => talkApi.turn(id, taken.wav, { merge, final, over }, onEvent));
  }

  function tick(): void {
    if (!mic) return;
    const now = performance.now();
    const { pauseMs } = timing;
    const loud = mic.level();
    if (phase.value === "tutor") {
      const step = vadStep(vad, loud, now, {
        pauseMs,
        threshold: interruptThreshold(floor, falseAlarmMargin),
        minSpeechMs: VAD_DEFAULTS.minSpeechMs,
      });
      vad = step.state;
      if (pushToTalk.value) {
        player.resume();
        mic.drop();
        return;
      }
      if (step.event === "start" && now - tutorSince < BARGE_IN_MS) {
        player.stop();
        newGeneration();
        patienceMs = adaptPatience(patienceMs, "tooEarly");
        lines.value = dropLastTutorLine(lines.value);
        mergeNext = true;
        replyDone = true;
        speakingSince = now;
        phase.value = "speaking";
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
    if (phase.value === "sending" && settling.value && silentLongEnough(now)) settling.value = false;
    if (pushToTalk.value) {
      if (held.length > 0) releaseHeld();
      return;
    }
    const options = { pauseMs, threshold: voiceThreshold(floor), minSpeechMs: VAD_DEFAULTS.minSpeechMs };
    if (phase.value === "sending") {
      const step = vadStep(vad, loud, now, options);
      vad = step.state;
      if (step.event === "start") {
        wentOn = true;
        settling.value = true;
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
    if (!["listening", "speaking", "thinking"].includes(phase.value)) return;
    const step = vadStep(vad, loud, now, options);
    vad = step.state;
    if (step.event === "start") {
      phase.value = "speaking";
      speakingSince = now;
    } else if (step.event === "end") {
      send(false);
      return;
    } else if (vad.phase === "quiet" && vad.voiceSince === null) {
      mic.drop();
    }
    // Under the server's cap: a very long turn is sent in parts rather than refused.
    if (phase.value === "speaking" && speakingSince !== null && now - speakingSince > (timing.maxTurnSec - 2) * 1000) {
      send(false);
      return;
    }
    if (phase.value === "thinking" && !helpAsked && waitingSince !== null && now - waitingSince > timing.helpAfterMs) {
      helpAsked = true;
      quietSince = null;
      const id = sessionId;
      if (id) void run((onEvent) => talkApi.help(id, onEvent));
    }
  }

  /** Call inside the tap that starts the call: the mic prompt and the audio unlock both need it. */
  async function start(body: {
    topic: string | null;
    tone?: string | null;
    voice?: string;
    lang?: string;
  }): Promise<void> {
    player.unlock();
    mic = await startTalkMic();
    timer = setInterval(tick, TICK_MS);
    phase.value = "connecting";
    await run((onEvent) => talkApi.start(body, onEvent));
  }

  /** "I'm done": answer now, whatever the pause says. */
  function finishTurn(): void {
    if (phase.value === "speaking") send(true);
    else if (phase.value === "sending") {
      doneAsked = true;
      settling.value = false;
      if (held.length > 0) releaseHeld();
    } else if (phase.value === "thinking" && sessionId) {
      const id = sessionId;
      mergeNext = false;
      wentOn = false;
      waitingSince = null;
      quietSince = null;
      phase.value = "sending";
      void run((onEvent) => talkApi.reply(id, onEvent));
    }
  }

  function retry(): void {
    const id = sessionId;
    if (!id) return;
    errorCode.value = null;
    quietSince = null;
    phase.value = "sending";
    void run(async (onEvent) => {
      await talkApi.reply(id, (event) => {
        // Nothing left to answer: the failure was in the opening or a help line, so just listen.
        if (event.type === "error" && event.code === "nothing_to_answer") listen();
        else onEvent(event);
      });
    });
  }

  function holdStart(): void {
    if (!mic || !["listening", "thinking", "tutor"].includes(phase.value)) return;
    if (phase.value === "tutor") {
      interrupt(performance.now());
      silenceInterrupted();
    } else {
      newGeneration();
      replyDone = true;
    }
    mic.drop();
    speakingSince = performance.now();
    phase.value = "speaking";
  }

  function holdEnd(): void {
    if (phase.value === "speaking") send(true);
  }

  function release(): void {
    clearInterval(timer);
    mic?.close();
    mic = null;
    player.stop();
  }

  async function end(): Promise<void> {
    if (phase.value === "ending") return;
    release();
    if (!sessionId) return;
    phase.value = "ending";
    try {
      onReview(await talkApi.end(sessionId));
    } catch {
      phase.value = "reviewFailed";
    }
  }

  onBeforeUnmount(() => {
    const live = sessionId && phase.value !== "ending" && phase.value !== "reviewFailed";
    release();
    // Leaving mid-call still ends it; the review is written then, or the next time the talk is opened.
    if (live && sessionId) void talkApi.end(sessionId).catch(() => undefined);
  });

  return {
    phase,
    settling,
    lines,
    pending,
    pushToTalk,
    errorCode,
    connected,
    level,
    start,
    finishTurn,
    retry,
    holdStart,
    holdEnd,
    end,
  };
}
