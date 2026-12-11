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

  it("joins the chunks it is given in order", () => {
    const out = downsample([new Float32Array(3).fill(0.25), new Float32Array(3).fill(-0.25)], 48_000);
    expect(Array.from(out, (s) => Math.sign(s))).toEqual([1, -1]);
  });
});
