/**
 * Spec — a bar for work that reports no progress of its own: it moves from the first second, slows as the usual time
 * passes, and never claims to be done.
 */
import { describe, expect, it } from "vitest";
import { expectedProgress } from "./expected-progress";

const MINUTE = 60_000;

describe("expectedProgress", () => {
  it("starts empty and is most of the way there after the usual time", () => {
    expect(expectedProgress(0, MINUTE)).toBe(0);
    expect(expectedProgress(MINUTE, MINUTE)).toBeGreaterThan(75);
  });

  it("keeps moving, and never reaches the end by itself", () => {
    expect(expectedProgress(3 * MINUTE, MINUTE)).toBeGreaterThan(expectedProgress(2 * MINUTE, MINUTE));
    expect(expectedProgress(60 * MINUTE, MINUTE)).toBeLessThanOrEqual(95);
  });

  it("is empty when the server's clock is ahead of the device's", () => {
    expect(expectedProgress(-5000, MINUTE)).toBe(0);
  });
});
