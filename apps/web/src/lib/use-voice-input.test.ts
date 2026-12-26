/**
 * Spec — voice input, shared by every text box (translate, word questions, mentor, grammar check).
 *
 * 1. Recording starts on request; a refused microphone says so and records nothing.
 * 2. Finishing sends the recording to be read and returns the words; it reports "processing" meanwhile.
 * 3. A failed reading says why (too long, anything else) and returns nothing; one the plan lacks
 *    hands its id to the place instead of an error.
 * 4. When voice is switched off on the server, the mic disappears from every box at once.
 * 5. The words join what was already typed, never replace it, and never pass the box's limit.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../platform/api";

const transcribe = vi.fn();
vi.mock("../platform/api", async (original) => ({
  ...(await original<typeof import("../platform/api")>()),
  api: { transcribe: (...args: unknown[]) => transcribe(...args) },
}));
const startWavRecording = vi.fn();
vi.mock("./wav-recorder", () => ({ startWavRecording: () => startWavRecording() }));

const { joinSpoken, useVoiceInput, voiceAvailable } = await import("./use-voice-input");

const onLocked = vi.fn();

function fakeRecording() {
  return { stop: vi.fn().mockResolvedValue(new Blob()), cancel: vi.fn(), level: () => 0.5 };
}

beforeEach(() => {
  transcribe.mockReset();
  startWavRecording.mockReset();
  onLocked.mockReset();
  voiceAvailable.value = true;
});

describe("useVoiceInput", () => {
  it("records, then returns the words it read", async () => {
    startWavRecording.mockResolvedValue(fakeRecording());
    transcribe.mockResolvedValue({ text: "hola" });
    const voice = useVoiceInput(onLocked);
    await voice.start();
    expect(voice.recording.value).toBe(true);
    expect(voice.level()).toBe(0.5);

    const pending = voice.finish();
    expect(voice.recording.value).toBe(false);
    expect(voice.transcribing.value).toBe(true);
    expect(await pending).toBe("hola");
    expect(voice.transcribing.value).toBe(false);
  });

  it("says the microphone was refused", async () => {
    startWavRecording.mockRejectedValue(new Error("denied"));
    const voice = useVoiceInput(onLocked);
    await voice.start();
    expect(voice.recording.value).toBe(false);
    expect(voice.errorKey.value).toBe("web.voice.denied");
  });

  it.each([
    [new ApiError(422, { code: "voice_too_long", max: 60 }), "web.voice.tooLong"],
    [new Error("network"), "web.voice.failed"],
  ])("says why reading failed (%s)", async (error, key) => {
    startWavRecording.mockResolvedValue(fakeRecording());
    transcribe.mockRejectedValue(error);
    const voice = useVoiceInput(onLocked);
    await voice.start();
    expect(await voice.finish()).toBeNull();
    expect(voice.errorKey.value).toBe(key);
  });

  it("hands a refused feature's id to the place, not an error", async () => {
    startWavRecording.mockResolvedValue(fakeRecording());
    transcribe.mockRejectedValue(new ApiError(403, { code: "feature_locked", feature: "voiceInput" }));
    const voice = useVoiceInput(onLocked);
    await voice.start();
    expect(await voice.finish()).toBeNull();
    expect(onLocked).toHaveBeenCalledWith("voiceInput");
    expect(voice.errorKey.value).toBeNull();
  });

  it("hides the mic everywhere when voice is off", async () => {
    startWavRecording.mockResolvedValue(fakeRecording());
    transcribe.mockRejectedValue(new ApiError(404, { code: "voice_off" }));
    const voice = useVoiceInput(onLocked);
    await voice.start();
    await voice.finish();
    expect(voiceAvailable.value).toBe(false);
  });
});

describe("joinSpoken", () => {
  it("adds the words after what was typed", () => {
    expect(joinSpoken("", "hola", 100)).toBe("hola");
    expect(joinSpoken("Say ", "hola", 100)).toBe("Say hola");
    expect(joinSpoken("Say", "hola", 100)).toBe("Say hola");
  });

  it("stays within the limit", () => {
    expect(joinSpoken("abc", "defgh", 6)).toBe("abc de");
  });
});
