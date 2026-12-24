import { expect, it, vi } from "vitest";
import { oneAtATime } from "./one-at-a-time";

it("runs once more after the current run, however often it was asked for", async () => {
  const finish: (() => void)[] = [];
  const task = vi.fn(() => new Promise<void>((resolve) => finish.push(resolve)));
  const run = oneAtATime(task);
  const done = run();
  void run();
  void run();
  expect(task).toHaveBeenCalledTimes(1);
  finish[0]?.();
  await vi.waitFor(() => expect(task).toHaveBeenCalledTimes(2));
  finish[1]?.();
  await done;
  expect(task).toHaveBeenCalledTimes(2);
  void run();
  expect(task).toHaveBeenCalledTimes(3);
});
