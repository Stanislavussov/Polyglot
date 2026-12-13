import { describe, expect, it } from "vitest";
import { downsample, loudness } from "./wav-recorder";

describe("loudness", () => {
  it("is zero for silence and for an empty slice", () => {
    expect(loudness(new Float32Array(256))).toBe(0);
    expect(loudness(new Float32Array(0))).toBe(0);
  });

  it("moves visibly for a quiet voice", () => {
    expect(loudness(new Float32Array(256).fill(0.02))).toBeGreaterThan(0.2);
  });

  it("grows with volume and never passes 1", () => {
    const quiet = loudness(new Float32Array(256).fill(0.05));
    const loud = loudness(new Float32Array(256).fill(0.3));
    expect(loud).toBeGreaterThan(quiet);
    expect(loudness(new Float32Array(256).fill(1))).toBe(1);
  });
});

describe("downsample", () => {
  it("keeps speech-band sound at 16 kHz", () => {
    const steady = downsample([new Float32Array(4800).fill(0.5)], 48_000);
    expect(steady.length).toBe(1600);
    expect(steady[800]! / 0x7fff).toBeCloseTo(0.5, 2);
  });

  it("filters out hiss above 8 kHz instead of folding it into the voice", () => {
    // 24 kHz at a 48 kHz rate: every other sample flips. Picking every third sample keeps it at full volume.
    const hiss = Float32Array.from({ length: 4800 }, (_, i) => (i % 2 === 0 ? 0.5 : -0.5));
    const out = downsample([hiss], 48_000);
    const peak = Math.max(...Array.from(out, (s) => Math.abs(s))) / 0x7fff;
    expect(peak).toBeLessThan(0.2);
  });

  function tone(hz: number, rate: number, seconds = 0.2): Float32Array {
    return Float32Array.from(
      { length: Math.round(rate * seconds) },
      (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate),
    );
  }
  // The middle of the clip, clear of the filter's run-in at both ends.
  function peak(out: Int16Array): number {
    const middle = Array.from(out.subarray(Math.floor(out.length / 4), Math.floor((out.length * 3) / 4)));
    return Math.max(...middle.map((s) => Math.abs(s))) / 0x7fff;
  }

  it("removes the hiss of s and sh sounds just above 8 kHz, which would fold onto the consonants", () => {
    // 10 kHz folds to 6 kHz at 16 kHz; averaging three samples left half of it in.
    expect(peak(downsample([tone(10_000, 48_000)], 48_000))).toBeLessThan(0.02);
    expect(peak(downsample([tone(12_000, 44_100)], 44_100))).toBeLessThan(0.02);
  });

  it("keeps the whole voice band at full strength, up to the consonants", () => {
    expect(peak(downsample([tone(300, 48_000)], 48_000))).toBeCloseTo(0.5, 2);
    expect(peak(downsample([tone(3_000, 48_000)], 48_000))).toBeCloseTo(0.5, 2);
    expect(peak(downsample([tone(5_500, 48_000)], 48_000))).toBeGreaterThan(0.47);
  });

  it("keeps the length and the pitch from a 44.1 kHz microphone", () => {
    const out = downsample([tone(1_000, 44_100, 1)], 44_100);
    expect(out.length).toBe(16_000);
    expect(peak(out)).toBeCloseTo(0.5, 2);
    // 1 kHz at 16 kHz crosses zero 2000 times a second.
    const crossings = Array.from(out).filter((s, i) => i > 0 && s >= 0 !== out[i - 1]! >= 0).length;
    expect(Math.abs(crossings - 2000)).toBeLessThan(4);
  });

  it("passes a 16 kHz microphone through untouched", () => {
    const out = downsample([Float32Array.from([0.25, -0.5, 0.75])], 16_000);
    expect(Array.from(out, (s) => Math.round((s / 0x7fff) * 100) / 100)).toEqual([0.25, -0.5, 0.75]);
  });

  it("joins the chunks it is given in order", () => {
    const out = downsample([new Float32Array(3).fill(0.25), new Float32Array(3).fill(-0.25)], 48_000);
    expect(Array.from(out, (s) => Math.sign(s))).toEqual([1, -1]);
  });
});
