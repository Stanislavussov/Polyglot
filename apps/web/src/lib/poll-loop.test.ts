import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pollLoop } from "./poll-loop";

describe("pollLoop", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("repeats the step every interval while it asks to go on", async () => {
    const step = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const loop = pollLoop(step, { intervalMs: 1000, maxTries: 10, onGiveUp: vi.fn() });
    loop.start();
    await vi.advanceTimersByTimeAsync(5000);
    expect(step).toHaveBeenCalledTimes(3);
  });

  it("gives up after maxTries and says so once", async () => {
    const onGiveUp = vi.fn();
    const step = vi.fn().mockResolvedValue(true);
    pollLoop(step, { intervalMs: 1000, maxTries: 3, onGiveUp }).start();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(step).toHaveBeenCalledTimes(3);
    expect(onGiveUp).toHaveBeenCalledTimes(1);
  });

  it("keeps going through a failed step, counting it as a try", async () => {
    const step = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(false);
    pollLoop(step, { intervalMs: 1000, maxTries: 5, onGiveUp: vi.fn() }).start();
    await vi.advanceTimersByTimeAsync(5000);
    expect(step).toHaveBeenCalledTimes(2);
  });

  it("stops when told and restarts its count on start", async () => {
    const step = vi.fn().mockResolvedValue(true);
    const onGiveUp = vi.fn();
    const loop = pollLoop(step, { intervalMs: 1000, maxTries: 2, onGiveUp });
    loop.start();
    await vi.advanceTimersByTimeAsync(1000);
    loop.stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(step).toHaveBeenCalledTimes(1);
    loop.start();
    await vi.advanceTimersByTimeAsync(5000);
    expect(step).toHaveBeenCalledTimes(3);
    expect(onGiveUp).toHaveBeenCalledTimes(1);
  });
});
