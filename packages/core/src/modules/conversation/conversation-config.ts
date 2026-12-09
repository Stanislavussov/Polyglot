import type { ConversationConfig } from "../../ports/settings.port.js";

/**
 * One copy, read by both the db settings adapter (a missing `conversation` row) and the
 * settings service: the TTS/STT defaults are duplicated "byte-identical" in two files, and
 * this feature does not need a second place to drift.
 *
 * Models start on what production already runs: Whisper large-v3 is the only transcriber
 * that handled Kazakh in the Task 80 probe, and grok-voice/eve is the live pronunciation
 * voice. The voice benchmark (apps/voice-benchmark) decides the switch to a better voice.
 */
export const DEFAULT_CONVERSATION_CONFIG: ConversationConfig = {
  sttModelId: "openai/whisper-large-v3",
  chatModelId: "",
  checkModelId: "google/gemini-3.1-flash-lite",
  reviewModelId: "",
  ttsModelId: "x-ai/grok-voice-tts-1.0",
  voices: ["eve"],
  ttsStressMarks: false,
  pauseMs: 700,
  helpAfterMs: 8000,
  maxTurnSec: 60,
  maxSessionMin: 20,
  // Task 90 «Цена и качество»: a monthly pool keeps the worst case under the plan price.
  // Free is a one-off taste (`once`), the rest a monthly pool; see minutes.ts.
  minutesPerMonth: { free: 3, plus: 60, pro: 300, unlimited: null },
  trialMinutes: 30,
};
