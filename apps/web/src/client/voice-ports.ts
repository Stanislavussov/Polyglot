import type { CapturedPhrase, LessonSource, TrackId } from "../lib/lesson-types";

// What a talk with the tutor and a recorded lesson hear and say. See `ports.ts`.

/** Open for as long as a call lasts: the learner's speech is cut into turns without asking for the microphone again. */
export interface OpenMicrophone {
  /** How loud it is now, 0 (silence) to 1. */
  level: () => number;
  /** All that was heard since the last `take` or `drop`, as a WAV. Null: nothing. */
  take: () => { wav: Blob; seconds: number } | null;
  /** Forgets what was heard: the tutor was talking, or the learner was silent. */
  drop: () => void;
  close: () => void;
}
export interface CallMicrophone {
  /** Rejects when the learner or the device refuses. */
  open: () => Promise<OpenMicrophone>;
  /** Nobody is going to talk: the device may stop showing that it listens. */
  release: () => void;
}

/** The tutor's sentences, one after another as they come. */
export interface TutorVoice {
  /** Inside the tap that starts the call. */
  unlock: () => void;
  /** An MP3 in base64. */
  enqueue: (sound: string | null) => void;
  stop: () => void;
  /** Falls silent but keeps its place: the sound that interrupted may turn out to be a cough. */
  pause: () => void;
  resume: () => void;
  /** There is something to say, paused or not. */
  playing: () => boolean;
  onIdle: (callback: () => void) => void;
}
export interface TutorVoices {
  open: () => TutorVoice;
}

export interface LessonHears {
  phrase: (track: TrackId, phrase: CapturedPhrase) => void;
  /** Speech was heard on this track just now. */
  heard: (track: TrackId, at: number) => void;
  /** Sharing stopped, or the microphone went away. */
  ended: (track: TrackId) => void;
}
export interface LessonCapture {
  tracks: readonly TrackId[];
  level: (track: TrackId) => number;
  /** Milliseconds since the recording started: the clock every phrase is placed on. */
  elapsed: () => number;
  /** Shares the tab or the screen again after sharing stopped; inside a tap. */
  reshare: () => Promise<void>;
  /** Stops listening and hands over the phrases still being spoken. */
  stop: () => void;
}
export interface LessonEars {
  /** Whether the sound of another tab or of the whole screen can be had here. */
  hearsOthers: () => boolean;
  /** Inside a tap. Rejects with `LessonCaptureError`. */
  listen: (source: LessonSource, hears: LessonHears) => Promise<LessonCapture>;
}

/** Reaches a learner who is looking at something else. */
export interface Attention {
  /** On the way in: may the app send notices? */
  ask: () => void;
  /** Stands where the learner sees it from another tab. Null: as it was. */
  title: (text: string | null) => void;
  /** False: it was not shown. */
  notify: (title: string, body: string) => boolean;
}
