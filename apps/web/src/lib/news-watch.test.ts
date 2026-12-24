import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHECK_MS, createNewsWatch } from "./news-watch";

describe("news watch", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setUp() {
    const ask = vi.fn(async () => "a");
    const onNews = vi.fn(async () => undefined);
    return { ask, onNews, watch: createNewsWatch(ask, onNews) };
  }

  it("tells once when the stamp changes, not about the first one", async () => {
    const { ask, onNews, watch } = setUp();
    watch.start();
    await vi.advanceTimersByTimeAsync(CHECK_MS * 3);
    expect(ask).toHaveBeenCalledTimes(4);
    expect(onNews).not.toHaveBeenCalled();
    ask.mockResolvedValue("b");
    await vi.advanceTimersByTimeAsync(CHECK_MS * 3);
    expect(onNews).toHaveBeenCalledTimes(1);
  });

  it("asks nothing while stopped, and on return tells at once what came meanwhile", async () => {
    const { ask, onNews, watch } = setUp();
    watch.start();
    await vi.advanceTimersByTimeAsync(0);
    watch.stop();
    ask.mockResolvedValue("b");
    await vi.advanceTimersByTimeAsync(CHECK_MS * 10);
    expect(ask).toHaveBeenCalledTimes(1);
    watch.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(onNews).toHaveBeenCalledTimes(1);
  });

  it("goes on after a failed check", async () => {
    const { ask, onNews, watch } = setUp();
    watch.start();
    await vi.advanceTimersByTimeAsync(0);
    ask.mockRejectedValueOnce(new Error("offline")).mockResolvedValue("b");
    await vi.advanceTimersByTimeAsync(CHECK_MS * 2);
    expect(onNews).toHaveBeenCalledTimes(1);
  });
});
