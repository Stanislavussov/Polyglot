import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHECK_MS, createNewsWatch, MAX_REFRESHES } from "./news-watch";

describe("news watch", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setUp() {
    const ask = vi.fn(async (): Promise<string | null> => "a");
    const refresh = vi.fn(async () => undefined);
    return { ask, refresh, watch: createNewsWatch(ask, refresh) };
  }

  it("tells once when the stamp changes, not about the first one", async () => {
    const { ask, refresh, watch } = setUp();
    watch.start();
    await vi.advanceTimersByTimeAsync(CHECK_MS * 3);
    expect(ask).toHaveBeenCalledTimes(4);
    expect(refresh).not.toHaveBeenCalled();
    ask.mockResolvedValue("b");
    await vi.advanceTimersByTimeAsync(CHECK_MS * 3);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("asks nothing while stopped, and on return tells at once what came meanwhile", async () => {
    const { ask, refresh, watch } = setUp();
    watch.start();
    await vi.advanceTimersByTimeAsync(0);
    watch.stop();
    ask.mockResolvedValue("b");
    await vi.advanceTimersByTimeAsync(CHECK_MS * 10);
    expect(ask).toHaveBeenCalledTimes(1);
    watch.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("goes on after a failed check", async () => {
    const { ask, refresh, watch } = setUp();
    watch.start();
    await vi.advanceTimersByTimeAsync(0);
    ask.mockRejectedValueOnce(new Error("offline")).mockResolvedValue("b");
    await vi.advanceTimersByTimeAsync(CHECK_MS * 2);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("tries a failed refresh again, but not for ever", async () => {
    const { ask, refresh, watch } = setUp();
    watch.start();
    await vi.advanceTimersByTimeAsync(0);
    ask.mockResolvedValue("b");
    refresh.mockRejectedValueOnce(new Error("offline"));
    await vi.advanceTimersByTimeAsync(CHECK_MS * 4);
    expect(refresh).toHaveBeenCalledTimes(2);

    ask.mockResolvedValue("c");
    refresh.mockClear();
    refresh.mockRejectedValue(new Error("the database is down"));
    await vi.advanceTimersByTimeAsync(CHECK_MS * 10);
    expect(refresh).toHaveBeenCalledTimes(MAX_REFRESHES);
  });

  it("stops asking a server that refuses, until the learner returns", async () => {
    const { ask, watch } = setUp();
    ask.mockResolvedValue(null);
    watch.start();
    await vi.advanceTimersByTimeAsync(CHECK_MS * 10);
    expect(ask).toHaveBeenCalledTimes(1);
    watch.start();
    expect(ask).toHaveBeenCalledTimes(2);
  });
});
