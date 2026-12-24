import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope } from "vue";
import { useHold } from "./use-hold";

describe("holding a button", () => {
  const held = vi.fn();
  const short = vi.fn();
  let scope = effectScope();
  let hold: ReturnType<typeof useHold>;

  beforeEach(() => {
    vi.useFakeTimers();
    scope = effectScope();
    hold = scope.run(() => useHold({ seconds: 2, held, short })) as typeof hold;
  });
  afterEach(() => {
    scope.stop();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("counts the seconds down and then fires once, with the finger still down", () => {
    hold.press(1);
    expect(hold.left.value).toBe(2);
    vi.advanceTimersByTime(1000);
    expect(hold.left.value).toBe(1);
    expect(held).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(hold.left.value).toBeNull();
    expect(held).toHaveBeenCalledTimes(1);
    hold.release(1);
    vi.advanceTimersByTime(5000);
    expect(held).toHaveBeenCalledTimes(1);
    expect(short).not.toHaveBeenCalled();
  });

  it("only explains itself when let go early, and starts from the full time again", () => {
    hold.press(1);
    vi.advanceTimersByTime(1900);
    hold.release(1);
    expect(short).toHaveBeenCalledTimes(1);
    expect(hold.left.value).toBeNull();
    hold.press(2);
    vi.advanceTimersByTime(1900);
    expect(held).not.toHaveBeenCalled();
    expect(hold.left.value).toBe(1);
  });

  it("goes on when a second finger touches or lets go", () => {
    hold.press(1);
    vi.advanceTimersByTime(1500);
    hold.press(2);
    hold.release(2);
    vi.advanceTimersByTime(500);
    expect(held).toHaveBeenCalledTimes(1);
    expect(short).not.toHaveBeenCalled();
  });

  it("does nothing after its screen is gone", () => {
    hold.press(1);
    scope.stop();
    vi.advanceTimersByTime(5000);
    expect(held).not.toHaveBeenCalled();
  });
});
