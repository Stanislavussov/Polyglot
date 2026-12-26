import { ref } from "vue";
import { api } from "../platform/api";
import { type PaidFeatureEmits } from "../vue/paid-features";
import { ApiError } from "./api-error";
import { lockedFeature } from "./locked-feature";
import { startWavRecording, type WavRecording } from "./wav-recorder";

// One switch for every box: once the server says voice is off, no box offers the mic again.
export const voiceAvailable = ref(
  typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia !== undefined,
);

const VOICE_ERRORS: Record<string, string> = {
  voice_too_long: "web.voice.tooLong",
};

export function joinSpoken(typed: string, spoken: string, maxLength: number): string {
  const joined = typed === "" || /\s$/.test(typed) ? typed + spoken : `${typed} ${spoken}`;
  return joined.slice(0, maxLength);
}

export function useVoiceInput(onLocked: (...args: PaidFeatureEmits["locked"]) => void) {
  const recording = ref(false);
  const transcribing = ref(false);
  const errorKey = ref<string | null>(null);
  const errorParams = ref<Record<string, string | number>>({});
  let recorder: WavRecording | null = null;

  function level(): number {
    return recorder?.level() ?? 0;
  }

  async function start(): Promise<void> {
    errorKey.value = null;
    try {
      recorder = await startWavRecording();
      recording.value = true;
    } catch {
      errorKey.value = "web.voice.denied";
    }
  }

  // Same path as the bot's voice message: the server reads the recording with the same model and gate.
  async function finish(): Promise<string | null> {
    const active = recorder;
    if (!active) return null;
    recorder = null;
    recording.value = false;
    transcribing.value = true;
    try {
      return (await api.transcribe(await active.stop())).text;
    } catch (error) {
      const code = error instanceof ApiError ? (error.code ?? "") : "";
      if (code === "voice_off") voiceAvailable.value = false;
      const locked = lockedFeature(error);
      if (locked) {
        onLocked(locked);
        return null;
      }
      errorKey.value = VOICE_ERRORS[code] ?? "web.voice.failed";
      errorParams.value = { max: error instanceof ApiError ? (error.body.max ?? 0) : 0 };
      return null;
    } finally {
      transcribing.value = false;
    }
  }

  function cancel(): void {
    recorder?.cancel();
    recorder = null;
    recording.value = false;
  }

  return { recording, transcribing, errorKey, errorParams, level, start, finish, cancel };
}
