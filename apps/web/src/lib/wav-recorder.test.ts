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

function tone(hz: number, rate: number, seconds: number): Float32Array {
  return Float32Array.from({ length: rate * seconds }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate));
}

function peak(samples: Int16Array): number {
  // Skip the edges, where the filter has no neighbours on one side.
  return Math.max(...Array.from(samples.slice(200, -200), (s) => Math.abs(s))) / 0x7fff;
}

describe("downsample", () => {
  it("keeps a steady level and the length of 16 kHz audio", () => {
    const steady = downsample([new Float32Array(4800).fill(0.5)], 48_000);
    expect(steady.length).toBe(1600);
    expect(steady[800]! / 0x7fff).toBeCloseTo(0.5, 2);
  });

  it("keeps speech sounds up to the consonants at full strength", () => {
    expect(peak(downsample([tone(1000, 48_000, 0.2)], 48_000))).toBeGreaterThan(0.48);
    expect(peak(downsample([tone(5000, 48_000, 0.2)], 48_000))).toBeGreaterThan(0.45);
    expect(peak(downsample([tone(5000, 44_100, 0.2)], 44_100))).toBeGreaterThan(0.45);
  });

  it("removes sound above 8 kHz instead of folding it back into the voice", () => {
    expect(peak(downsample([tone(10_000, 48_000, 0.2)], 48_000))).toBeLessThan(0.03);
    expect(peak(downsample([tone(20_000, 48_000, 0.2)], 48_000))).toBeLessThan(0.03);
  });

  it("joins the chunks it is given in order", () => {
    const out = downsample([new Float32Array(2400).fill(0.25), new Float32Array(2400).fill(-0.25)], 48_000);
    expect(Math.sign(out[300]!)).toBe(1);
    expect(Math.sign(out[1300]!)).toBe(-1);
  });
});
