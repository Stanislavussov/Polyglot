/**
 * Spec — the sound of "Radio intercept": the search and the caught wave are one broadcast.
 * 1. A voice on the air says its phrase over and over; the next one on the dial takes its place.
 * 2. A caught voice is not cut short: it ends its phrase while the noise melts away, says it once more and is silent.
 * 3. "Listen" says the phrase once, without the noise.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RadioSound } from "./sound";

class Param {
  value = 0;
  setTargetAtTime(value: number): void {
    this.value = value;
  }
}
class Node {
  gain = new Param();
  frequency = new Param();
  Q = new Param();
  type = "";
  connect(next: Node): Node {
    return next;
  }
}
class Source extends Node {
  buffer: { clip?: string } | null = null;
  loop = false;
  onended: (() => void) | null = null;
  playing = false;
  start(): void {
    this.playing = true;
    if (this.buffer?.clip) said.push(this);
  }
  stop(): void {
    this.end();
  }
  end(): void {
    if (!this.playing) return;
    this.playing = false;
    this.onended?.();
  }
}
let said: Source[] = [];
let gains: Node[] = [];

class Context {
  sampleRate = 10;
  currentTime = 0;
  destination = new Node();
  resume = async (): Promise<void> => undefined;
  suspend = async (): Promise<void> => undefined;
  close = async (): Promise<void> => undefined;
  createGain = (): Node => {
    const gain = new Node();
    gains.push(gain);
    return gain;
  };
  createBiquadFilter = (): Node => new Node();
  createBufferSource = (): Source => new Source();
  createBuffer = (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) });
  decodeAudioData = async (bytes: string) => ({ clip: bytes });
}

const heard = (): (string | undefined)[] => said.map(({ buffer }) => buffer?.clip);
const last = (): Source => said.at(-1) as Source;
const voice = (): number => (gains[0] as Node).gain.value;
const noise = (): number => (gains[1] as Node).gain.value;
const later = () => vi.advanceTimersByTimeAsync(1000);

beforeEach(() => {
  said = [];
  gains = [];
  vi.useFakeTimers();
  vi.stubGlobal("AudioContext", Context);
  vi.stubGlobal(
    "Audio",
    class {
      pause(): void {}
    },
  );
  vi.stubGlobal("fetch", async (address: string) => ({
    ok: true,
    arrayBuffer: async () => /([^/]+)[.]mp3$/.exec(address)?.[1],
  }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the search", () => {
  it("says a voice over and over, in the noise, until the knob passes to the next one", async () => {
    const sound = new RadioSound();
    await sound.seek("one");
    sound.near(0.5);
    expect(voice()).toBeGreaterThan(0);
    expect(noise()).toBeGreaterThan(0);
    last().end();
    await later();
    last().end();
    await later();
    expect(heard()).toEqual(["one", "one", "one"]);

    await sound.seek("two");
    await later();
    expect(heard()).toEqual(["one", "one", "one", "two"]);
    expect(said.filter(({ playing }) => playing)).toEqual([last()]);
  });

  it("leaves only the noise between two voices", async () => {
    const sound = new RadioSound();
    await sound.seek("one");
    await sound.seek();
    await later();
    expect(said.some(({ playing }) => playing)).toBe(false);
    expect(noise()).toBeGreaterThan(0);
  });
});

describe("a caught voice", () => {
  it("ends its phrase without the noise, says it once more and is silent", async () => {
    const sound = new RadioSound();
    await sound.seek("one");
    sound.near(0.9);
    const caught = last();
    sound.lock();
    await later();
    expect(last()).toBe(caught);
    expect(caught.playing).toBe(true);
    expect([voice(), noise()]).toEqual([1, 0]);
    caught.end();
    await later();
    last().end();
    await later();
    expect(heard()).toEqual(["one", "one"]);
  });

  it("caught in the pause between two repeats, says its phrase once", async () => {
    const sound = new RadioSound();
    await sound.seek("one");
    last().end();
    sound.lock();
    await later();
    last().end();
    await later();
    expect(heard()).toEqual(["one", "one"]);
  });
});

it('"Listen" says the phrase once, without the noise', async () => {
  const sound = new RadioSound();
  await sound.seek("one");
  sound.lock();
  await sound.say("one");
  last().end();
  await later();
  expect(heard()).toEqual(["one", "one"]);
  expect([voice(), noise()]).toEqual([1, 0]);
});
