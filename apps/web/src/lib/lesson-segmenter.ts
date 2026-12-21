import { initialVad, type VadState, vadStep } from "./turn-taking";

/**
 * Cuts one track of a lesson into phrases, in the browser, from the loudness alone: each phrase
 * goes to the transcriber on its own while the lesson goes on, and silence is never sent.
 */

// A teacher thinking mid-sentence pauses longer than a learner in a talk; a phrase cut there
// loses the words around the cut.
export const SEGMENT_PAUSE_MS = 1000;
// Under the server's limit for one phrase (`maxTurnSec`, 60 s), and short enough that the
// transcript keeps up with the lesson.
export const SEGMENT_MAX_MS = 30_000;
export const SEGMENT_THRESHOLD = 0.2;
// A cough, a click or a chair is shorter than this.
const SEGMENT_MIN_SPEECH_MS = 300;
// The first syllable is quieter than the rest: a little of what came before the voice rides along.
const PRE_ROLL_MS = 400;

export interface Phrase {
  /** From the start of the recording. */
  startMs: number;
  durationMs: number;
  slices: Float32Array[];
}

export interface Segmenter {
  /** One slice of sound, its loudness (0–1) and when it ended; a finished phrase, or null. */
  push(slice: Float32Array, level: number, now: number): Phrase | null;
  /** The phrase still being spoken when the recording stops. */
  flush(now: number): Phrase | null;
}

interface Timed {
  slice: Float32Array;
  at: number;
}

export function createSegmenter(): Segmenter {
  let vad: VadState = initialVad();
  let recent: Timed[] = [];
  let phrase: Timed[] | null = null;
  let phraseStart = 0;

  const close = (now: number): Phrase | null => {
    if (!phrase || phrase.length === 0) {
      phrase = null;
      return null;
    }
    const done: Phrase = { startMs: phraseStart, durationMs: now - phraseStart, slices: phrase.map((t) => t.slice) };
    phrase = null;
    return done;
  };

  return {
    push(slice, level, now) {
      const step = vadStep(vad, level, now, {
        pauseMs: SEGMENT_PAUSE_MS,
        threshold: SEGMENT_THRESHOLD,
        minSpeechMs: SEGMENT_MIN_SPEECH_MS,
      });
      vad = step.state;
      const timed = { slice, at: now };

      if (phrase) {
        phrase.push(timed);
        if (step.event === "end") return close(now);
        if (now - phraseStart >= SEGMENT_MAX_MS) {
          // A monologue goes on past the cut: the next piece starts where this one stopped.
          const done = close(now);
          phrase = [];
          phraseStart = now;
          return done;
        }
        return null;
      }

      recent.push(timed);
      // The voice has to last a moment before it counts, so the slices that started it are already here.
      const keepFrom = (vad.voiceSince ?? now) - PRE_ROLL_MS;
      recent = recent.filter((t) => t.at > keepFrom);
      if (step.event === "start") {
        phrase = recent;
        // A slice is stamped when it ends, so the phrase starts one slice before its first stamp.
        const sliceMs = recent.length > 1 ? (recent[1]?.at ?? 0) - (recent[0]?.at ?? 0) : 0;
        phraseStart = Math.max(0, (recent[0]?.at ?? now) - sliceMs);
        recent = [];
      }
      return null;
    },
    flush(now) {
      recent = [];
      vad = initialVad();
      return close(now);
    },
  };
}
