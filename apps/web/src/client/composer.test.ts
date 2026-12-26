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
import { ApiError } from "../lib/api-error";
import { createComposer, joinSpoken } from "./composer";

const transcribe = vi.fn();
const start = vi.fn();
const read = vi.fn();
const onLocked = vi.fn();
const off = vi.fn();
const open = () =>
  createComposer({
    api: { transcribe },
    clipboard: { read, readable: () => true, write: vi.fn() },
    microphone: { off },
    offers: { show: onLocked },
    recorder: { available: () => true, start },
  });

function fakeRecording() {
  return { stop: vi.fn().mockResolvedValue(new Blob()), cancel: vi.fn(), level: () => 0.5 };
}

beforeEach(() => {
  for (const mock of [transcribe, start, read, onLocked, off]) mock.mockReset();
});

describe("createComposer", () => {
  it("records, then returns the words it read", async () => {
    start.mockResolvedValue(fakeRecording());
    transcribe.mockResolvedValue({ text: "hola" });
    const voice = open();
    await voice.record();
    expect(voice.get().voice).toBe("recording");
    expect(voice.level()).toBe(0.5);

    const pending = voice.finish();
    expect(voice.get().voice).toBe("reading");
    expect(await pending).toBe("hola");
    expect(voice.get().voice).toBeNull();
  });

  it("says the microphone was refused", async () => {
    start.mockRejectedValue(new Error("denied"));
    const voice = open();
    await voice.record();
    expect(voice.get().voice).toBeNull();
    expect(voice.get().error?.key).toBe("web.voice.denied");
  });

  it.each([
    [new ApiError(422, { code: "voice_too_long", max: 60 }), "web.voice.tooLong"],
    [new Error("network"), "web.voice.failed"],
  ])("says why reading failed (%s)", async (error, key) => {
    start.mockResolvedValue(fakeRecording());
    transcribe.mockRejectedValue(error);
    const voice = open();
    await voice.record();
    expect(await voice.finish()).toBeNull();
    expect(voice.get().error?.key).toBe(key);
  });

  it("hands a refused feature's id to the place, not an error", async () => {
    start.mockResolvedValue(fakeRecording());
    transcribe.mockRejectedValue(new ApiError(403, { code: "feature_locked", feature: "voiceInput" }));
    const voice = open();
    await voice.record();
    expect(await voice.finish()).toBeNull();
    expect(onLocked).toHaveBeenCalledWith("voiceInput");
    expect(voice.get().error).toBeNull();
  });

  it("lets the microphone go when the box closed while the learner was asked for it", async () => {
    const recording = fakeRecording();
    start.mockResolvedValue(recording);
    const voice = open();
    const started = voice.record();
    voice.stop();
    await started;
    expect(recording.cancel).toHaveBeenCalledOnce();
    expect(voice.get().voice).toBeNull();
  });

  it("pastes within the limit, and nothing when the clipboard is refused", async () => {
    read.mockResolvedValueOnce(" hola amigo ");
    expect(await open().paste(4)).toBe("hola");
    read.mockRejectedValueOnce(new Error("denied"));
    expect(await open().paste(4)).toBe("");
  });

  it("hides the mic everywhere when voice is off", async () => {
    start.mockResolvedValue(fakeRecording());
    transcribe.mockRejectedValue(new ApiError(404, { code: "voice_off" }));
    const voice = open();
    await voice.record();
    await voice.finish();
    expect(off).toHaveBeenCalledOnce();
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
