import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../platform/api";
import { createUploadQueue } from "./lesson-uploads";

const noWait = () => Promise.resolve();

describe("lesson upload queue", () => {
  it("sends phrases while earlier ones are still on their way, a few at a time", async () => {
    let inFlight = 0;
    let most = 0;
    const done: number[] = [];
    const queue = createUploadQueue<number, number>({
      send: async (n) => {
        inFlight++;
        most = Math.max(most, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 5));
        inFlight--;
        return n;
      },
      onSent: (_n, value) => done.push(value),
      concurrency: 3,
      wait: noWait,
    });
    for (let n = 1; n <= 7; n++) queue.add(n);
    expect(queue.pending()).toBe(7);
    await queue.drain();

    expect(done.sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(most).toBe(3);
    expect(queue.pending()).toBe(0);
  });

  it("sends a phrase again after a dropped connection or a server hiccup", async () => {
    const send = vi
      .fn<(n: number) => Promise<string>>()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockRejectedValueOnce(new ApiError(502, { code: "transcribe_failed" }))
      .mockResolvedValueOnce("ok");
    const onSent = vi.fn();
    const queue = createUploadQueue({ send, onSent, wait: noWait });
    queue.add(1);
    await queue.drain();

    expect(send).toHaveBeenCalledTimes(3);
    expect(onSent).toHaveBeenCalledWith(1, "ok");
  });

  it("gives a phrase up after several tries and says how many were lost", async () => {
    const onLost = vi.fn();
    const queue = createUploadQueue<number, string>({
      send: async () => {
        throw new TypeError("Failed to fetch");
      },
      onSent: vi.fn(),
      onLost,
      wait: noWait,
    });
    queue.add(1);
    await queue.drain();
    expect(onLost).toHaveBeenCalledWith(1);
  });

  it("stops sending when the lesson can take no more: it ran past its hour or was closed", async () => {
    const send = vi.fn(async () => {
      throw new ApiError(409, { code: "lesson_ended" });
    });
    const onStop = vi.fn();
    const queue = createUploadQueue<number, string>({ send, onSent: vi.fn(), onStop, wait: noWait, concurrency: 1 });
    queue.add(1);
    queue.add(2);
    await queue.drain();
    queue.add(3);
    await queue.drain();

    expect(onStop).toHaveBeenCalledWith("lesson_ended");
    expect(send).toHaveBeenCalledTimes(1);
  });
});
