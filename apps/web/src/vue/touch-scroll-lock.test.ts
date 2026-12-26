import { describe, expect, it } from "vitest";
import { canScrollBy, touchMoveBlocked } from "./touch-scroll-lock";

const list = (scrollTop: number) => ({ scrollTop, scrollHeight: 1000, clientHeight: 400 });

describe("canScrollBy", () => {
  it("scrolls back up only when the content is not at the top", () => {
    expect(canScrollBy(list(0), 30)).toBe(false);
    expect(canScrollBy(list(10), 30)).toBe(true);
  });

  it("scrolls further down only until the end of the content", () => {
    expect(canScrollBy(list(600), -30)).toBe(false);
    expect(canScrollBy(list(590), -30)).toBe(true);
  });

  it("treats the iOS bounce past either edge as the edge", () => {
    expect(canScrollBy(list(-12), 30)).toBe(false);
    expect(canScrollBy(list(612), -30)).toBe(false);
  });
});

describe("touchMoveBlocked", () => {
  it("lets a list inside the modal scroll while it has room", () => {
    expect(touchMoveBlocked([list(200)], { dx: 0, dy: -40, fingers: 1 })).toBe(false);
  });

  it("stops the page behind from scrolling once the list hits its edge", () => {
    expect(touchMoveBlocked([list(600)], { dx: 0, dy: -40, fingers: 1 })).toBe(true);
    expect(touchMoveBlocked([list(0)], { dx: 0, dy: 40, fingers: 1 })).toBe(true);
  });

  it("stops the page when the finger is on something that does not scroll", () => {
    expect(touchMoveBlocked([], { dx: 0, dy: 40, fingers: 1 })).toBe(true);
  });

  it("lets an outer list take over when the inner one is at its edge", () => {
    expect(touchMoveBlocked([list(0), list(300)], { dx: 0, dy: 40, fingers: 1 })).toBe(false);
  });

  it("leaves sideways swipes and pinch zoom alone", () => {
    expect(touchMoveBlocked([], { dx: 60, dy: 10, fingers: 1 })).toBe(false);
    expect(touchMoveBlocked([], { dx: 0, dy: 40, fingers: 2 })).toBe(false);
  });

  it("ignores a touch that has not moved yet", () => {
    expect(touchMoveBlocked([], { dx: 0, dy: 0, fingers: 1 })).toBe(false);
  });
});
