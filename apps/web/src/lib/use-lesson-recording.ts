import { computed, onBeforeUnmount, ref, shallowRef } from "vue";
import { ApiError } from "../platform/api";
import { lessonApi } from "../platform/lesson-api";
import { t } from "../vue/i18n";
import { type CaptureFailure, type LessonCapture, LessonCaptureError, startLessonCapture } from "./lesson-capture";
import { type SilenceWarning, silenceWarnings, type TrackState } from "./lesson-silence";
import type { CapturedPhrase, LessonLine, LessonSource, TrackId } from "./lesson-types";
import { createUploadQueue } from "./lesson-uploads";
import type { TalkLine } from "./talk-transcript";
import type { TalkDetail } from "./talk-types";

export type RecordingPhase = "idle" | "starting" | "recording" | "finishing" | "reviewing" | "reviewFailed";

interface Job {
  track: TrackId;
  phrase: CapturedPhrase;
}

const TICK_MS = 1000;
// The last phrases are still on their way when "End" is pressed; past this the review goes ahead without them.
const DRAIN_LIMIT_MS = 45_000;

/** A line goes where it was said, whichever transcription came back first. */
export function placeLine(lines: readonly (TalkLine & { at: number })[], line: TalkLine & { at: number }) {
  if (lines.some((l) => l.turnId === line.turnId)) return [...lines];
  const next = [...lines, line];
  return next.sort((a, b) => a.at - b.at || a.turnId - b.turnId);
}

/**
 * One lesson recording (Task 92): the tracks, each phrase sent as soon as it is cut, the live
 * transcript, the "no sound" warnings, and the review at the end.
 */
export function useLessonRecording(onReview: (detail: TalkDetail) => void) {
  const phase = ref<RecordingPhase>("idle");
  const lines = shallowRef<(TalkLine & { at: number })[]>([]);
  const tracks = ref<readonly TrackId[]>([]);
  const trackState = ref<Partial<Record<TrackId, TrackState>>>({});
  const elapsedMs = ref(0);
  const pending = ref(0);
  const lost = ref(0);
  const stoppedCode = ref<string | null>(null);

  let capture: LessonCapture | null = null;
  let sessionId: Promise<string> | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  let lessonSession: string | null = null;

  const queue = createUploadQueue<Job, LessonLine | null>({
    send: async (job) => lessonApi.phrase(await (sessionId as Promise<string>), job.track, job.phrase),
    onSent: (job, line) => {
      pending.value = queue.pending() - 1;
      if (!line) return;
      lines.value = placeLine(lines.value, {
        turnId: line.turnId,
        role: line.role,
        text: line.text,
        mistakes: line.mistakes,
        at: job.phrase.offsetMs,
      });
    },
    onLost: () => {
      pending.value = queue.pending() - 1;
      lost.value += 1;
    },
    onStop: (code) => {
      stoppedCode.value = code;
      // Nothing more will be taken: listening on would only spend the learner's attention.
      if (phase.value === "recording") stopListening();
    },
  });

  const warnings = computed<Partial<Record<TrackId, SilenceWarning>>>(() =>
    phase.value === "recording" && stoppedCode.value === null
      ? silenceWarnings({ startedAt: 0, now: elapsedMs.value, tracks: trackState.value })
      : {},
  );

  function markTrack(track: TrackId, patch: TrackState): void {
    trackState.value = { ...trackState.value, [track]: { ...trackState.value[track], ...patch } };
  }

  function stopListening(): void {
    clearInterval(timer);
    capture?.stop();
    capture = null;
  }

  /** Call straight from the click: the share picker opens only on a tap. `maxMs` ends the recording by itself. */
  async function start(
    source: LessonSource,
    lang: string | undefined,
    maxMs: number,
  ): Promise<CaptureFailure | "lesson_limit" | "failed" | null> {
    phase.value = "starting";
    try {
      capture = await startLessonCapture(source, {
        phrase: (track, phrase) => {
          queue.add({ track, phrase });
          pending.value = queue.pending();
        },
        // Every slice of speech lands here; a reactive write per slice would redraw the page ten times a second.
        heard: (track, at) => {
          const state = trackState.value[track];
          if (!state?.lastHeardAt || at - state.lastHeardAt > TICK_MS) markTrack(track, { lastHeardAt: at });
        },
        ended: (track) => markTrack(track, { ended: true }),
      });
    } catch (err) {
      phase.value = "idle";
      return err instanceof LessonCaptureError ? err.reason : "failed";
    }
    tracks.value = capture.tracks;
    trackState.value = Object.fromEntries(capture.tracks.map((track) => [track, {}]));
    sessionId = lessonApi.start({ source, ...(lang ? { lang } : {}) }).then((started) => {
      lessonSession = started.id;
      return started.id;
    });
    try {
      await sessionId;
    } catch (err) {
      stopListening();
      phase.value = "idle";
      // The month's lessons ran out in another tab since the page loaded.
      return err instanceof ApiError && err.code === "lesson_limit" ? "lesson_limit" : "failed";
    }
    phase.value = "recording";
    timer = setInterval(() => {
      elapsedMs.value = capture?.elapsed() ?? elapsedMs.value;
      // A plan's lesson is an hour: past it the server takes no more phrases, so listening on would only mislead.
      if (elapsedMs.value >= maxMs && stoppedCode.value === null) {
        stoppedCode.value = "too_long";
        stopListening();
      }
    }, TICK_MS);
    return null;
  }

  async function reshare(): Promise<boolean> {
    try {
      await capture?.reshare();
    } catch {
      return false;
    }
    markTrack("teacher", { ended: false, lastHeardAt: capture?.elapsed() ?? 0 });
    return true;
  }

  async function finish(): Promise<void> {
    if (!lessonSession) return;
    phase.value = "reviewing";
    try {
      onReview(await lessonApi.end(lessonSession));
      phase.value = "idle";
    } catch {
      phase.value = "reviewFailed";
    }
  }

  async function end(): Promise<void> {
    if (phase.value !== "recording") return;
    stopListening();
    phase.value = "finishing";
    await Promise.race([queue.drain(), new Promise((resolve) => setTimeout(resolve, DRAIN_LIMIT_MS))]);
    await finish();
  }

  /** A reload or a closed tab ends the recording; the browser asks first. */
  function guardUnload(event: BeforeUnloadEvent): void {
    if (phase.value !== "recording" && phase.value !== "finishing") return;
    event.preventDefault();
  }
  window.addEventListener("beforeunload", guardUnload);

  onBeforeUnmount(() => {
    window.removeEventListener("beforeunload", guardUnload);
    stopListening();
  });

  return {
    phase,
    lines,
    tracks,
    warnings,
    elapsedMs,
    pending,
    lost,
    stoppedCode,
    level: (track: TrackId) => () => capture?.level(track) ?? 0,
    start,
    reshare,
    end,
    retryReview: finish,
    label: (track: TrackId) => t(`web.lesson.track.${track}`),
  };
}
