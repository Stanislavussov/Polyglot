/**
 * When the learner has finished speaking (Task 90), decided in the browser from the mic level
 * alone. A pause only ends a stretch of speech; whether the *turn* is over is the server's call,
 * which may answer "wait" — the pause then grows, so a slow, thoughtful speaker stops being cut.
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

const PAUSE_STEP_MS = 250;
const PAUSE_CEILING_MS = 1600;
const PAUSE_RELAX_MS = 50;

/** Each "wait" (we stopped listening too soon) lengthens the pause; each answered turn eases it back. */
export function adaptPause(currentMs: number, baseMs: number, outcome: "wait" | "answered"): number {
  if (outcome === "wait") return Math.min(PAUSE_CEILING_MS, Math.max(currentMs, baseMs) + PAUSE_STEP_MS);
  return Math.max(baseMs, currentMs - PAUSE_RELAX_MS);
}

/**
 * The learner stayed quiet after the tutor decided to wait. Help only fits someone looking for a
 * word; after a hesitation the tutor answers what was said, since an unasked-for hint reads as
 * the tutor missing the point.
 */
export function silenceAfterWait(reason: string): "help" | "answer" {
  return reason === "asking_for_word" || reason === "trailing_connector" || reason === "silence" ? "help" : "answer";
}
