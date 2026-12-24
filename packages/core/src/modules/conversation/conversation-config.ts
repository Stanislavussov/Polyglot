import type { ConversationConfig } from "../../ports/settings.port.js";

/**
 * One copy, read by both the db settings adapter (a missing `conversation` row) and the
 * settings service: the TTS/STT defaults are duplicated "byte-identical" in two files, and
 * this feature does not need a second place to drift.
 *
 * Scribe v2 and Eleven v4 Turbo replaced Whisper and grok-voice after testers found Whisper
 * mishearing accented speech and the grok voice flat (2026-12). The old pair stays as the
 * fallback: Whisper large-v3 is the only transcriber that handled Kazakh in the Task 80 probe.
 */
export const DEFAULT_CONVERSATION_CONFIG: ConversationConfig = {
  sttModelId: "elevenlabs/scribe-v2",
  sttFallbackModelId: "openai/whisper-large-v3",
  sttModelByLang: {},
  chatModelId: "",
  checkModelId: "google/gemini-3.1-flash-lite",
  repairModelId: "google/gemini-3.1-flash-lite",
  reviewModelId: "",
  ttsModelId: "elevenlabs/eleven-v4-turbo",
  voices: ["sarah", "laura", "alice", "george", "brian", "daniel"],
  // Eleven v4 Turbo's language list stops short of Kazakh; Eleven v3 covers it, a little slower.
  ttsByLang: { kk: { modelId: "elevenlabs/eleven-v3", voice: "sarah" } },
  ttsFallbackModelId: "x-ai/grok-voice-tts-1.0",
  ttsFallbackVoice: "eve",
  ttsStressMarks: false,
  // Short, because it only starts the work: the browser holds the voice back until the silence is
  // long enough to mean "I've finished" (turn-taking.ts).
  pauseMs: 500,
  helpAfterMs: 8000,
  maxTurnSec: 60,
  maxSessionMin: 20,
  // Task 90 «Цена и качество»: a monthly pool keeps the worst case under the plan price.
  minutesPerMonth: { free: 3, plus: 60, pro: 300, unlimited: null },
  // Task 92: a recorded lesson is only in the dearest plan; an hour costs about $0.15–0.30 in transcription.
  lessonsPerMonth: { pro: 8, unlimited: null },
};
