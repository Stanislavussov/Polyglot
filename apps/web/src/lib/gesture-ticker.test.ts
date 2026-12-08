import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGestureTicker } from "./gesture-ticker";

describe("gesture ticker", () => {
  // Fake timers move Date.now along with the timers, so the ticker sees time pass as each callback runs.
  const clock = () => Date.now();
  const advance = (ms: number) => vi.advanceTimersByTime(ms);

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it("plays a tick at once where the phone can vibrate any time", () => {
    const play = vi.fn();
    const ticker = createGestureTicker(play, { immediate: true, clock });
    ticker.request();
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("holds a tick until the finger's next move where only a gesture may play it", () => {
    const play = vi.fn();
    const ticker = createGestureTicker(play, { immediate: false, clock });
    ticker.request();
    expect(play).not.toHaveBeenCalled();
    ticker.flush();
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("plays a held tick from the timers started by the touch, while the slide is young", () => {
    const play = vi.fn();
    const ticker = createGestureTicker(play, { immediate: false, clock });
    ticker.begin();
    advance(300);
    ticker.request();
    advance(40);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("plays each held tick once, whichever comes first", () => {
    const play = vi.fn();
    const ticker = createGestureTicker(play, { immediate: false, clock });
    ticker.begin();
    ticker.request();
    ticker.request();
    ticker.flush();
    advance(100);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("stops its timers once the touch is too old to lend its gesture", () => {
    const play = vi.fn();
    const ticker = createGestureTicker(play, { immediate: false, clock });
    ticker.begin();
    advance(1200);
    ticker.request();
    advance(200);
    expect(play).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("drops a held tick and its timers when the finger lifts", () => {
    const play = vi.fn();
    const ticker = createGestureTicker(play, { immediate: false, clock });
    ticker.begin();
    ticker.request();
    ticker.end();
    advance(100);
    ticker.flush();
    expect(play).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
