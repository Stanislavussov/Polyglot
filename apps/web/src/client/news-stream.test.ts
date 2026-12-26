import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createNewsStream, MAX_REFRESHES, REOPEN_MS, RETRY_MS, type StreamHandlers } from "./news-stream";

/**
 * Spec — what an open page does with the server's stream of stamps.
 * 1. A stamp unlike the last one refreshes the page once; the very first is only remembered.
 * 2. Stopped, it holds no connection; on return it learns at once what came meanwhile.
 * 3. A failed refresh is tried again, a refused connection opened again, neither for ever: both reach the database.
 */
describe("news stream", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setUp() {
    let handlers: StreamHandlers | null = null;
    const close = vi.fn();
    const open = vi.fn((next: StreamHandlers) => {
      handlers = next;
      return close;
    });
    const refresh = vi.fn(async () => undefined);
    const stream = createNewsStream(open, refresh);
    const send = async (stamp: string) => {
      handlers?.stamp(stamp);
      await vi.advanceTimersByTimeAsync(0);
    };
    return { open, close, refresh, stream, send, refuse: () => handlers?.refused() };
  }

  it("tells once when the stamp changes, not about the first one", async () => {
    const { refresh, stream, send } = setUp();
    stream.start();
    await send("a");
    await send("a");
    expect(refresh).not.toHaveBeenCalled();
    await send("b");
    await send("b");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("refreshes once more for what came while it was refreshing", async () => {
    const { refresh, stream, send } = setUp();
    stream.start();
    await send("a");
    let finish = (): void => undefined;
    refresh.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve(undefined);
        }),
    );
    await send("b");
    await send("c");
    await send("d");
    expect(refresh).toHaveBeenCalledTimes(1);
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("holds no connection while stopped, and on return tells what came meanwhile", async () => {
    const { open, close, refresh, stream, send } = setUp();
    stream.start();
    await send("a");
    stream.stop();
    expect(close).toHaveBeenCalledTimes(1);
    stream.start();
    expect(open).toHaveBeenCalledTimes(2);
    await send("b");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("tries a failed refresh again, but not for ever", async () => {
    const { refresh, stream, send } = setUp();
    stream.start();
    await send("a");
    refresh.mockRejectedValue(new Error("the database is down"));
    await send("b");
    await vi.advanceTimersByTimeAsync(RETRY_MS * 10);
    expect(refresh).toHaveBeenCalledTimes(MAX_REFRESHES);
  });

  it("opens a refused connection again a few times, then waits for the learner to return", async () => {
    const { open, stream, refuse } = setUp();
    stream.start();
    for (const delay of REOPEN_MS) {
      refuse();
      await vi.advanceTimersByTimeAsync(delay);
    }
    expect(open).toHaveBeenCalledTimes(REOPEN_MS.length + 1);
    refuse();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(open).toHaveBeenCalledTimes(REOPEN_MS.length + 1);
    stream.start();
    expect(open).toHaveBeenCalledTimes(REOPEN_MS.length + 2);
  });

  it("does not open again after a stop", async () => {
    const { open, stream, refuse } = setUp();
    stream.start();
    refuse();
    stream.stop();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(open).toHaveBeenCalledTimes(1);
  });
});
