import { createSegmenter, SEGMENT_THRESHOLD } from "./lesson-segmenter";
import type { TrackId } from "./lesson-silence";
import { downsample, encodeWav, loudness } from "./wav-recorder";

/**
 * The browser side of a lesson recording (Task 92): the teacher's sound from a shared tab or
 * screen, the learner's microphone beside it — or one microphone for the whole room — each cut
 * into phrases on its own.
 */

export type LessonSource = "tab" | "screen" | "mic";

export interface CapturedPhrase {
  wav: Blob;
  offsetMs: number;
  seconds: number;
}

export interface LessonCaptureEvents {
  phrase(track: TrackId, phrase: CapturedPhrase): void;
  /** Speech was heard on this track just now. */
  heard(track: TrackId, at: number): void;
  /** Sharing stopped, or the microphone went away. */
  ended(track: TrackId): void;
}

export interface LessonCapture {
  tracks: readonly TrackId[];
  level(track: TrackId): number;
  /** Milliseconds since the recording started: the clock every phrase is placed on. */
  elapsed(): number;
  /** Share the tab or screen again after sharing stopped; call it from the button's click. */
  reshare(): Promise<void>;
  /** Stops listening and hands over the phrases still being spoken. */
  stop(): void;
}

export type CaptureFailure = "share_cancelled" | "no_share_audio" | "mic_denied" | "unsupported";

export class LessonCaptureError extends Error {
  constructor(readonly reason: CaptureFailure) {
    super(reason);
    this.name = "LessonCaptureError";
  }
}

interface UaData {
  mobile?: boolean;
  brands?: readonly { brand: string }[];
}

/**
 * Whether this browser can hand over a tab's or the screen's sound. Firefox and Safari share the
 * picture without the sound, and phones share neither, so only Chromium on a computer can.
 */
export function canShareAudio(nav: { mediaDevices?: { getDisplayMedia?: unknown }; userAgentData?: UaData }): boolean {
  if (typeof nav.mediaDevices?.getDisplayMedia !== "function") return false;
  const ua = nav.userAgentData;
  return ua !== undefined && ua.mobile !== true;
}

function failure(err: unknown, fallback: CaptureFailure): LessonCaptureError {
  if (err instanceof LessonCaptureError) return err;
  if (err instanceof DOMException && err.name === "NotSupportedError") return new LessonCaptureError("unsupported");
  return new LessonCaptureError(fallback);
}

async function shareStream(source: "tab" | "screen"): Promise<MediaStream> {
  let stream: MediaStream;
  try {
    // The browser wants a picture with every share; only its sound is used.
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: source === "tab" ? "browser" : "monitor" },
      // The teacher's voice as the call app plays it: our own processing would only blur it.
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      // Chromium hints: offer the screen's sound, and leave this tab out of the list.
      systemAudio: "include",
      selfBrowserSurface: "exclude",
    } as DisplayMediaStreamOptions);
  } catch (err) {
    throw failure(err, "share_cancelled");
  }
  if (stream.getAudioTracks().length === 0) {
    for (const track of stream.getTracks()) track.stop();
    throw new LessonCaptureError("no_share_audio");
  }
  return stream;
}

async function micStream(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (err) {
    throw failure(err, "mic_denied");
  }
}

interface Pipe {
  level: number;
  close(flush: boolean): void;
}

/** Must be called straight from the click: the share picker opens only on a tap. */
export async function startLessonCapture(source: LessonSource, events: LessonCaptureEvents): Promise<LessonCapture> {
  let share = source === "mic" ? null : await shareStream(source);
  let mic: MediaStream;
  try {
    mic = await micStream();
  } catch (err) {
    for (const track of share?.getTracks() ?? []) track.stop();
    throw err;
  }

  const context = new AudioContext();
  // Started after the pickers, past the tap that allowed sound: a context made then can start paused.
  void context.resume();
  const startedAt = performance.now();
  const elapsed = () => performance.now() - startedAt;
  const pipes = new Map<TrackId, Pipe>();

  function pipe(track: TrackId, stream: MediaStream): Pipe {
    const node = context.createMediaStreamSource(stream);
    // ScriptProcessorNode is deprecated but needs no worklet module, which the CSP would have to allow.
    const processor = context.createScriptProcessor(4096, 1, 1);
    const segmenter = createSegmenter();
    const emit = (phrase: ReturnType<typeof segmenter.flush>) => {
      if (!phrase) return;
      const samples = downsample(phrase.slices, context.sampleRate);
      if (samples.length === 0) return;
      events.phrase(track, {
        wav: encodeWav(samples),
        offsetMs: Math.round(phrase.startMs),
        seconds: samples.length / 16_000,
      });
    };
    const state: Pipe = {
      level: 0,
      close(flush) {
        state.level = 0;
        processor.onaudioprocess = null;
        processor.disconnect();
        node.disconnect();
        if (flush) emit(segmenter.flush(elapsed()));
      },
    };
    processor.onaudioprocess = (event) => {
      const slice = new Float32Array(event.inputBuffer.getChannelData(0));
      const now = elapsed();
      state.level = loudness(slice);
      if (state.level >= SEGMENT_THRESHOLD) events.heard(track, now);
      emit(segmenter.push(slice, state.level, now));
    };
    node.connect(processor);
    processor.connect(context.destination);
    for (const audio of stream.getAudioTracks()) {
      audio.addEventListener("ended", () => {
        state.close(true);
        events.ended(track);
      });
    }
    return state;
  }

  const teacherTrack: TrackId = "teacher";
  const micTrack: TrackId = share ? "me" : "room";
  if (share) pipes.set(teacherTrack, pipe(teacherTrack, share));
  pipes.set(micTrack, pipe(micTrack, mic));

  return {
    tracks: share ? [teacherTrack, micTrack] : [micTrack],
    level: (track) => pipes.get(track)?.level ?? 0,
    elapsed,
    async reshare() {
      if (source === "mic") return;
      const next = await shareStream(source);
      pipes.get(teacherTrack)?.close(true);
      for (const track of share?.getTracks() ?? []) track.stop();
      share = next;
      pipes.set(teacherTrack, pipe(teacherTrack, next));
    },
    stop() {
      for (const state of pipes.values()) state.close(true);
      pipes.clear();
      for (const track of [...(share?.getTracks() ?? []), ...mic.getTracks()]) track.stop();
      void context.close();
    },
  };
}
