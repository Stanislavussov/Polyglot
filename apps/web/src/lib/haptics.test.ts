import { describe, expect, it } from "vitest";
import { feel, shouldTick } from "./haptics";

describe("shouldTick", () => {
  it("ticks for the first piece", () => {
    expect(shouldTick(1000, null)).toBe(true);
  });

  it("merges pieces that land almost together into one tick", () => {
    expect(shouldTick(1050, 1000)).toBe(false);
  });

  it("ticks again once the last tick has faded", () => {
    expect(shouldTick(1200, 1000)).toBe(true);
  });
});

describe("feel", () => {
  it("gives a streamed piece the lightest touch", () => {
    expect(feel("tick")).toEqual({ vibrate: [10], taps: 1 });
  });

  it("makes sending a message firmer than a streamed piece", () => {
    expect(feel("tap").vibrate[0]).toBeGreaterThan(feel("tick").vibrate[0] ?? 0);
  });

  it("tells success and failure apart by rhythm, not strength alone", () => {
    expect(feel("success").taps).toBe(2);
    expect(feel("error").taps).toBe(3);
  });

  it("alternates buzz and pause in every Android pattern", () => {
    for (const event of ["tick", "tap", "success", "error"] as const) {
      expect(feel(event).vibrate.length % 2).toBe(1);
    }
  });
});
