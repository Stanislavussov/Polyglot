/**
 * When the learner has finished speaking (Task 90), decided in the browser from the mic level
 * alone. A short pause only ends a stretch of speech and starts the work on a reply; whether the
 * *turn* is over takes the server's reading of the words and a longer silence (`holdMs`) together.
 */

export interface VadOptions {
  pauseMs: number;
  /** Loudness (0–1, from `loudness`) that counts as voice. */
  threshold: number;
  /** Voice must last this long to count, so a cough or a click never starts a turn. */
  minSpeechMs: number;
}

export interface VadState {
  phase: "quiet" | "speech";
  voiceSince: number | null;
  lastVoiceAt: number;
}

export type VadEvent = "start" | "end" | null;

export const VAD_DEFAULTS = { threshold: 0.2, minSpeechMs: 200 } as const;

export function initialVad(): VadState {
  return { phase: "quiet", voiceSince: null, lastVoiceAt: 0 };
}

export function vadStep(
  state: VadState,
  level: number,
  now: number,
  options: VadOptions,
): { state: VadState; event: VadEvent } {
  const voiced = level >= options.threshold;
  if (state.phase === "quiet") {
    if (!voiced) return { state: { ...state, voiceSince: null }, event: null };
    const since = state.voiceSince ?? now;
    if (now - since < options.minSpeechMs) return { state: { ...state, voiceSince: since }, event: null };
    return { state: { phase: "speech", voiceSince: since, lastVoiceAt: now }, event: "start" };
  }
  if (voiced) return { state: { ...state, lastVoiceAt: now }, event: null };
  if (now - state.lastVoiceAt < options.pauseMs) return { state, event: null };
  return { state: { phase: "quiet", voiceSince: null, lastVoiceAt: state.lastVoiceAt }, event: "end" };
}

/**
 * How loud the room itself is. It follows a quieter moment at once and a louder one slowly, so the
 * gaps between words keep it down while a steady fan or street lifts it.
 */
const FLOOR_RISE_PER_SEC = 0.04;
const ABOVE_FLOOR = 0.1;
const THRESHOLD_CEILING = 0.45;

export function noiseFloor(current: number, level: number, elapsedMs: number): number {
  return Math.min(level, current + (FLOOR_RISE_PER_SEC * elapsedMs) / 1000);
}

/** Loudness that counts as voice in this room: without it, street noise would keep a turn open forever. */
export function voiceThreshold(floor: number): number {
  return Math.min(THRESHOLD_CEILING, Math.max(VAD_DEFAULTS.threshold, floor + ABOVE_FLOOR));
}

// Over the tutor the microphone also carries what is left of the tutor's own voice, so cutting in
// takes a louder voice than taking a turn in silence does.
const OVER_TUTOR = 0.1;
const OVER_TUTOR_CEILING = 0.7;

/** `margin` grows each time the tutor was stopped by something that turned out not to be speech. */
export function interruptThreshold(floor: number, margin: number): number {
  return Math.min(OVER_TUTOR_CEILING, voiceThreshold(floor) + OVER_TUTOR + margin);
}

// The reply is prepared from the first short pause; this is the silence that must pass before it is heard.
const HOLD_MS = 800;
// "Yesterday I went to the cinema" is a sentence, and very often not the end of the thought.
const HOLD_MAY_GO_ON_MS = 1800;
const PATIENCE_STEP_MS = 300;
const PATIENCE_EASE_MS = 60;
const PATIENCE_CEILING_MS = 1200;

export function holdMs(mayGoOn: boolean, patienceMs: number): number {
  return (mayGoOn ? HOLD_MAY_GO_ON_MS : HOLD_MS) + patienceMs;
}

/** Each reply that came too early buys this learner more silence; each one that did not eases it back. */
export function adaptPatience(currentMs: number, outcome: "tooEarly" | "answered"): number {
  if (outcome === "tooEarly") return Math.min(PATIENCE_CEILING_MS, currentMs + PATIENCE_STEP_MS);
  return Math.max(0, currentMs - PATIENCE_EASE_MS);
}
