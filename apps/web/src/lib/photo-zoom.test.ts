import { describe, expect, it } from "vitest";
import { between, clampZoom, distance, MAX_ZOOM, scrollKeeping } from "./photo-zoom";

describe("zooming a photo with two fingers", () => {
  it("never makes the photo smaller than its window, nor larger than is of use", () => {
    expect(clampZoom(0.4)).toBe(1);
    expect(clampZoom(2.5)).toBe(2.5);
    expect(clampZoom(40)).toBe(MAX_ZOOM);
  });

  it("measures the fingers and finds the middle between them", () => {
    expect(distance({ x: 0, y: 0 }, { x: 30, y: 40 })).toBe(50);
    expect(between({ x: 10, y: 20 }, { x: 30, y: 60 })).toEqual({ x: 20, y: 40 });
  });

  it("keeps the word between the fingers where it was", () => {
    const under = { x: 100, y: 50 };
    const held = { x: 0.25, y: 0.1 };
    const { left, top } = scrollKeeping(held, { width: 1200, height: 1500 }, under);
    expect({ x: (left + under.x) / 1200, y: (top + under.y) / 1500 }).toEqual(held);
  });
});
