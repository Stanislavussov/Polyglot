import { onBeforeUnmount, ref, shallowRef } from "vue";
import { ApiError } from "./api";
import { type TalkDetail, talkApi } from "./talk-api";
import { createTalkPlayer } from "./talk-player";
import { applyTalkEvent, dropLastTutorLine, type TalkEvent, type TalkLine } from "./talk-transcript";
import { adaptPause, initialVad, VAD_DEFAULTS, vadStep } from "./turn-taking";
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
  const remainingSec = ref<number | null>(null);
  const pushToTalk = ref(false);
  const errorCode = ref<string | null>(null);
  const connected = ref(false);

  const player = createTalkPlayer();
  let mic: TalkMic | null = null;
  let sessionId: string | null = null;
  let vad = initialVad();
  let pauseMs = timing.pauseMs;
  let mergeNext = false;
  let replyDone = true;
  let wrapUp = false;
  let waitingSince: number | null = null;
  let helpAsked = false;
  let speakingSince: number | null = null;
  // The learner went on speaking while their last part was still on its way to the server.
  let wentOn = false;
  let generation = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  const level = () => (phase.value === "tutor" ? 0 : (mic?.level() ?? 0));

  /** Speech that began while a part was in flight belongs to the same turn: go on with it, or send it. */
  function carryOn(): boolean {
    if (!wentOn) return false;
    wentOn = false;
    mergeNext = true;
    if (vad.phase === "speech") {
      speakingSince = vad.voiceSince ?? performance.now();
      phase.value = "speaking";
    } else {
      send(false);
    }
    return true;
  }

  function apply(event: TalkEvent, from: number): void {
    if (from !== generation) {
      // A reply the learner talked over keeps streaming for a moment. Its voice is dropped, and its
      // end must not touch the call: "done" would reset the microphone under the learner's words.
      if (event.type === "mistakes") lines.value = applyTalkEvent(lines.value, event);
      if (event.type === "done") remainingSec.value = event.remainingSec;
      return;
    }
    if (event.type === "session") {
      sessionId = event.id;
      connected.value = true;
      remainingSec.value = event.remainingSec;
      return;
    }
    if (event.type === "heard") pending.value = false;
    if (event.type === "wait") {
      phase.value = "thinking";
      mergeNext = true;
      pauseMs = adaptPause(pauseMs, timing.pauseMs, "wait");
      waitingSince = performance.now();
      helpAsked = false;
      carryOn();
      return;
    }
    if (event.type === "say") {
      if (wentOn) {
        // The learner had not finished: this reply answers half a thought, so it is never heard.
        generation++;
        replyDone = true;
        carryOn();
        return;
      }
      phase.value = "tutor";
      player.enqueue(event.audio);
    }
    if (event.type === "done") {
      remainingSec.value = event.remainingSec;
      wrapUp = event.wrapUp;
      pauseMs = adaptPause(pauseMs, timing.pauseMs, "answered");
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
    errorCode.value = code;
    phase.value = "failed";
  }

  async function run(request: (onEvent: (event: TalkEvent) => void) => Promise<void>): Promise<void> {
    const from = ++generation;
    replyDone = false;
    try {
      await request((event) => apply(event, from));
    } catch (err) {
      if (from === generation) fail(err instanceof ApiError ? (err.code ?? "talk_failed") : "talk_failed");
    }
  }

  function listen(): void {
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
    vad = initialVad();
    speakingSince = null;
    if (!taken || taken.seconds < MIN_TURN_SEC) {
      phase.value = mergeNext ? "thinking" : "listening";
      return;
    }
    const merge = mergeNext;
    mergeNext = false;
    wentOn = false;
    waitingSince = null;
    phase.value = "sending";
    pending.value = true;
    const id = sessionId;
    void run((onEvent) => talkApi.turn(id, taken.wav, { merge, final }, onEvent));
  }

  function tick(): void {
    if (!mic) return;
    const now = performance.now();
    if (phase.value === "tutor") {
      const step = vadStep(vad, mic.level(), now, { pauseMs, ...VAD_DEFAULTS });
      vad = step.state;
      const playedMs = player.playingForMs();
      if (step.event === "start" && playedMs !== null && playedMs < BARGE_IN_MS && !pushToTalk.value) {
        player.stop();
        generation++;
        lines.value = dropLastTutorLine(lines.value);
        mergeNext = true;
        replyDone = true;
        speakingSince = now;
        phase.value = "speaking";
        return;
      }
      if (vad.phase === "quiet") mic.drop();
      return;
    }
    if (pushToTalk.value) return;
    if (phase.value === "sending") {
      const step = vadStep(vad, mic.level(), now, { pauseMs, ...VAD_DEFAULTS });
      vad = step.state;
      if (step.event === "start") wentOn = true;
      if (!wentOn && vad.phase === "quiet") mic.drop();
      return;
    }
    if (!["listening", "speaking", "thinking"].includes(phase.value)) return;
    const step = vadStep(vad, mic.level(), now, { pauseMs, ...VAD_DEFAULTS });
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
    else if (phase.value === "thinking" && sessionId) {
      const id = sessionId;
      mergeNext = false;
      wentOn = false;
      waitingSince = null;
      phase.value = "sending";
      void run((onEvent) => talkApi.reply(id, onEvent));
    }
  }

  function retry(): void {
    const id = sessionId;
    if (!id) return;
    errorCode.value = null;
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
    player.stop();
    generation++;
    replyDone = true;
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
    lines,
    pending,
    remainingSec,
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
