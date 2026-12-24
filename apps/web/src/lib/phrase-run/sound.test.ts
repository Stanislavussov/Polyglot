import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RunSound } from "./sound";

/** Counts what would be heard. */
const heard = { clips: 0, stopped: 0, tones: 0 };
const node = () => ({ connect: (next: unknown) => next });
class FakeAudio {
  currentTime = 0;
  destination = {};
  resume = async () => undefined;
  decodeAudioData = async () => ({});
  createGain = () => ({
    ...node(),
    gain: { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined },
  });
  createOscillator = () => ({
    ...node(),
    frequency: { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined },
    start: () => {
      heard.tones += 1;
    },
    stop: () => undefined,
  });
  createBufferSource = () => ({
    ...node(),
    start: () => {
      heard.clips += 1;
    },
    stop: () => {
      heard.stopped += 1;
    },
  });
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  Object.assign(heard, { clips: 0, stopped: 0, tones: 0 });
  vi.stubGlobal("AudioContext", FakeAudio);
  vi.stubGlobal("fetch", async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }));
});
afterEach(() => vi.unstubAllGlobals());

describe("the sound of the run", () => {
  it("turned off, falls silent at once and stays so, signals and host alike", async () => {
    const sound = new RunSound(true);
    sound.say("start");
    await settle();
    expect(heard.clips).toBe(1);
    sound.turn(false);
    expect(heard.stopped).toBe(1);
    sound.say("win");
    sound.tone({ from: 440, seconds: 0.1 });
    await settle();
    expect(heard).toEqual({ clips: 1, stopped: 1, tones: 0 });
  });

  it("comes back when turned on again", async () => {
    const sound = new RunSound(true, false);
    sound.say("start");
    sound.turn(true);
    sound.tone({ from: 440, seconds: 0.1 });
    sound.say("win");
    await settle();
    expect(heard).toEqual({ clips: 1, stopped: 0, tones: 1 });
  });

  it("still reads out a phrase the learner asks for", async () => {
    new RunSound(false, false).sayNow("b1-11");
    await settle();
    expect(heard.clips).toBe(1);
  });
});
