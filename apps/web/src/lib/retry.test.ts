import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withRetries } from "./retry";

describe("withRetries", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("asks once when the first answer arrives", async () => {
    const task = vi.fn().mockResolvedValue("ok");
    await expect(withRetries(task, [1000, 3000])).resolves.toBe("ok");
    expect(task).toHaveBeenCalledTimes(1);
  });

  it("survives a server that is back before the pauses run out", async () => {
    const task = vi.fn().mockRejectedValueOnce(new Error("restarting")).mockResolvedValue("ok");
    const answer = withRetries(task, [1000, 3000]);
    await vi.advanceTimersByTimeAsync(999);
    expect(task).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(answer).resolves.toBe("ok");
  });

  it("gives the last failure once every pause is used", async () => {
    const task = vi.fn().mockRejectedValue(new Error("down"));
    const answer = expect(withRetries(task, [1000, 3000])).rejects.toThrow("down");
    await vi.advanceTimersByTimeAsync(4000);
    await answer;
    expect(task).toHaveBeenCalledTimes(3);
  });
});
