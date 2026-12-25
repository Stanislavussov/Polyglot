/**
 * Spec — the level test on the page:
 * 1. The server is asked once for each level, not for each question.
 * 2. Going back over a level's edge forgets the next level: another answer may lead elsewhere.
 * 3. A lost connection loses no answer: the retry sends them all again.
 * 4. A test left half-way goes on where it was; a finished one starts anew.
 */
import { describe, expect, it, vi } from "vitest";
import type { LevelStep } from "./types";
import { levelTestOf, SKIP, useLevelTest } from "./use-level-test";

const block = (name: string): LevelStep => ({
  status: "ask",
  questions: [1, 2, 3, 4, 5, 6].map((n) => ({ id: `${name}${n}`, sentence: "a ___", options: ["x", "y", "z"] })),
});

async function answer(test: ReturnType<typeof useLevelTest>, given: string): Promise<void> {
  for (const char of given) await test.choose(char === SKIP ? SKIP : Number(char));
}

describe("the level test on the page", () => {
  it("asks for a level at a time and ends with the result", async () => {
    const done: LevelStep = { status: "done", title: "Between", text: "…" };
    const send = vi
      .fn()
      .mockResolvedValueOnce(block("a"))
      .mockResolvedValueOnce(block("b"))
      .mockResolvedValueOnce(done);
    const test = useLevelTest(send);
    await test.load();
    expect(test.question.value?.id).toBe("a1");
    await answer(test, "01x201");
    expect(test.question.value?.id).toBe("b1");
    await answer(test, "000000");
    expect(test.outcome.value).toEqual(done);
    expect(send.mock.calls.map(([answers]) => answers)).toEqual(["", "01x201", "01x201000000"]);
  });

  it("forgets the next level when an answer before it is taken back", async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(block("a"))
      .mockResolvedValueOnce(block("b"))
      .mockResolvedValueOnce(block("c"));
    const test = useLevelTest(send);
    await test.load();
    await answer(test, "000000");
    test.back();
    expect(test.question.value?.id).toBe("a6");
    await answer(test, "x");
    expect(send).toHaveBeenLastCalledWith("00000x");
    expect(test.question.value?.id).toBe("c1");
  });

  it("keeps the answers when the connection is lost", async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(block("a"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(block("b"));
    const test = useLevelTest(send);
    await test.load();
    await answer(test, "000000");
    expect(test.failed.value).toBe(true);
    await test.load();
    expect(send).toHaveBeenLastCalledWith("000000");
    expect(test.failed.value).toBe(false);
    expect(test.question.value?.id).toBe("b1");
  });

  it("goes on where it was left, and starts anew once it has ended", async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(block("a"))
      .mockResolvedValueOnce({ status: "done", title: "Between", text: "…" });
    const left = levelTestOf("de", send);
    await left.load();
    await answer(left, "01");
    expect(levelTestOf("en", send).question.value).toBeNull();
    const again = levelTestOf("de", send);
    expect(again.question.value?.id).toBe("a3");
    await answer(again, "0000");
    expect(levelTestOf("de", send).question.value).toBeNull();
  });
});
