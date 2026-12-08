import { describe, expect, it } from "vitest";
import { dockSlotAt, scrubTicks } from "./dock-scrub";

// A bar 400px wide at x=0, its top at y=700, four buttons of 100px each.
const BAR = { left: 0, top: 700, width: 400 };

describe("dockSlotAt", () => {
  it("picks the button under the finger", () => {
    expect(dockSlotAt({ x: 10, y: 720 }, BAR, 4)).toBe(0);
    expect(dockSlotAt({ x: 150, y: 720 }, BAR, 4)).toBe(1);
    expect(dockSlotAt({ x: 399, y: 720 }, BAR, 4)).toBe(3);
  });

  it("keeps the edge button when the finger slides past the side of the bar", () => {
    expect(dockSlotAt({ x: -30, y: 720 }, BAR, 4)).toBe(0);
    expect(dockSlotAt({ x: 460, y: 720 }, BAR, 4)).toBe(3);
  });

  it("follows a finger that drifts a little above the bar while sliding", () => {
    expect(dockSlotAt({ x: 250, y: 660 }, BAR, 4)).toBe(2);
  });

  it("lets go when the finger is dragged well up into the page, so releasing there goes nowhere", () => {
    expect(dockSlotAt({ x: 250, y: 560 }, BAR, 4)).toBeNull();
  });
});

describe("scrubTicks", () => {
  it("ticks when the finger reaches a new button", () => {
    expect(scrubTicks(0, 1)).toBe(true);
  });

  it("stays quiet while the finger moves within one button", () => {
    expect(scrubTicks(2, 2)).toBe(false);
  });

  it("stays quiet when the finger leaves the bar", () => {
    expect(scrubTicks(1, null)).toBe(false);
  });

  it("ticks when the finger comes back onto the bar", () => {
    expect(scrubTicks(null, 3)).toBe(true);
  });
});
