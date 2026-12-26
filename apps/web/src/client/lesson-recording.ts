import { isApiError } from "../lib/api-error";
import { type SilenceWarning, silenceWarnings, type TrackState } from "../lib/lesson-silence";
import {
  type CapturedPhrase,
  type CaptureFailure,
  LessonCaptureError,
  type LessonLine,
  type LessonSource,
  type TrackId,
} from "../lib/lesson-types";
import { createUploadQueue } from "../lib/lesson-uploads";
import type { TalkLine } from "../lib/talk-transcript";
import type { TalkDetail } from "../lib/talk-types";
import type { LessonApi } from "./lesson-api";
import { createStore, type Store } from "./store";
import type { LessonCapture, LessonEars } from "./voice-ports";

export type RecordingPhase = "idle" | "starting" | "recording" | "finishing" | "reviewing" | "reviewFailed";
type PlacedLine = TalkLine & { at: number };

interface Job {
  track: TrackId;
  phrase: CapturedPhrase;
}

const TICK_MS = 1000;
// The last phrases are still on their way when "End" is pressed; past this the review goes ahead without them.
const DRAIN_LIMIT_MS = 45_000;

/** A line goes where it was said, whichever transcription came back first. */
export function placeLine(lines: readonly PlacedLine[], line: PlacedLine): PlacedLine[] {
  if (lines.some((l) => l.turnId === line.turnId)) return [...lines];
  const next = [...lines, line];
  return next.sort((a, b) => a.at - b.at || a.turnId - b.turnId);
}

export interface LessonRecordingState {
  phase: RecordingPhase;
  lines: readonly PlacedLine[];
  tracks: readonly TrackId[];
  heard: Partial<Record<TrackId, TrackState>>;
  elapsedMs: number;
  /** A phrase never reached the transcript. */
  isIncomplete: boolean;
  /** Nothing more is taken: the server's word for why. */
  stoppedCode: string | null;
  reshareFailed: boolean;
}

/** The sides of the lesson that seem broken. */
export function recordingWarnings(state: LessonRecordingState): Partial<Record<TrackId, SilenceWarning>> {
  const { phase, stoppedCode, elapsedMs, heard } = state;
  if (phase !== "recording" || stoppedCode !== null) return {};
  return silenceWarnings({ startedAt: 0, now: elapsedMs, tracks: heard });
}

export interface LessonRecording extends Store<LessonRecordingState> {
  /** Straight from the tap: sharing opens only on one. `maxMs` ends the recording by itself. Null: it goes. */
  start: (
    source: LessonSource,
    lang: string | undefined,
    maxMs: number,
  ) => Promise<CaptureFailure | "lesson_limit" | "failed" | null>;
  level: (track: TrackId) => number;
  /** Straight from the tap. */
  reshare: () => Promise<void>;
  end: () => Promise<void>;
  retryReview: () => Promise<void>;
  /** Closing the page now would lose some of the lesson. */
  wouldBeLost: () => boolean;
  stop: () => void;
}

/**
 * One lesson recording: the tracks, each phrase sent as soon as it is cut, the live transcript, the "no sound"
 * warnings, and the review at the end.
 */
export function createLessonRecording(
  ports: { lessonApi: Pick<LessonApi, "end" | "phrase" | "start">; lessonEars: Pick<LessonEars, "listen"> },
  onReview: (detail: TalkDetail) => void,
): LessonRecording {
  const { lessonApi, lessonEars } = ports;
  const { get, set, subscribe } = createStore<LessonRecordingState>({
    phase: "idle",
    lines: [],
    tracks: [],
    heard: {},
    elapsedMs: 0,
    isIncomplete: false,
    stoppedCode: null,
    reshareFailed: false,
  });
  let capture: LessonCapture | null = null;
  let session: Promise<string> | null = null;
  let sessionId: string | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;

  const queue = createUploadQueue<Job, LessonLine | null>({
    send: async ({ track, phrase }) => lessonApi.phrase(await (session as Promise<string>), track, phrase),
    onSent({ phrase }, line) {
      if (line) set({ lines: placeLine(get().lines, { ...line, at: phrase.offsetMs }) });
    },
    onLost: () => set({ isIncomplete: true }),
    onStop(code) {
      set({ stoppedCode: code });
      // Nothing more will be taken: listening on would only spend the learner's attention.
      if (get().phase === "recording") stopListening();
    },
  });

  function mark(track: TrackId, change: TrackState): void {
    const { heard } = get();
    set({ heard: { ...heard, [track]: { ...heard[track], ...change } } });
  }
  function stopListening(): void {
    clearInterval(timer);
    capture?.stop();
    capture = null;
  }
  async function review(): Promise<void> {
    if (!sessionId) return;
    set({ phase: "reviewing" });
    try {
      onReview(await lessonApi.end(sessionId));
      set({ phase: "idle" });
    } catch {
      set({ phase: "reviewFailed" });
    }
  }

  return {
    get,
    subscribe,
    async start(source, lang, maxMs) {
      set({ phase: "starting" });
      try {
        capture = await lessonEars.listen(source, {
          phrase: (track, phrase) => queue.add({ track, phrase }),
          // Every slice of speech lands here; a change per slice would redraw the page ten times a second.
          heard(track, at) {
            const last = get().heard[track]?.lastHeardAt;
            if (!last || at - last > TICK_MS) mark(track, { lastHeardAt: at });
          },
          ended: (track) => mark(track, { ended: true }),
        });
      } catch (error) {
        set({ phase: "idle" });
        return error instanceof LessonCaptureError ? error.reason : "failed";
      }
      const { tracks } = capture;
      set({ tracks, heard: Object.fromEntries(tracks.map((track) => [track, {}])) });
      session = lessonApi.start({ source, ...(lang ? { lang } : {}) }).then(({ id }) => id);
      try {
        sessionId = await session;
      } catch (error) {
        stopListening();
        set({ phase: "idle" });
        // The month's lessons ran out in another tab since the page loaded.
        return isApiError(error) && error.code === "lesson_limit" ? "lesson_limit" : "failed";
      }
      set({ phase: "recording" });
      timer = setInterval(() => {
        set({ elapsedMs: capture?.elapsed() ?? get().elapsedMs });
        // A plan's lesson is an hour: past it the server takes no more phrases, so listening on would only mislead.
        if (get().elapsedMs >= maxMs && get().stoppedCode === null) {
          set({ stoppedCode: "too_long" });
          stopListening();
        }
      }, TICK_MS);
      return null;
    },
    level: (track) => capture?.level(track) ?? 0,
    async reshare() {
      try {
        await capture?.reshare();
        mark("teacher", { ended: false, lastHeardAt: capture?.elapsed() ?? 0 });
        set({ reshareFailed: false });
      } catch {
        set({ reshareFailed: true });
      }
    },
    async end() {
      if (get().phase !== "recording") return;
      stopListening();
      set({ phase: "finishing" });
      await Promise.race([queue.drain(), new Promise((resolve) => setTimeout(resolve, DRAIN_LIMIT_MS))]);
      await review();
    },
    retryReview: review,
    wouldBeLost: () => ["recording", "finishing"].includes(get().phase),
    stop: stopListening,
  };
}
