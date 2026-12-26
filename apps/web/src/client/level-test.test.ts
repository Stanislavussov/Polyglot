/**
 * Spec — the level test on the page:
 * 1. The server is asked once for each level, not for each question.
 * 2. Going back over a level's edge forgets the next level: another answer may lead elsewhere.
 * 3. A lost connection loses no answer: the retry sends them all again.
 * 4. A test left half-way goes on where it was; a finished one starts anew.
 * 5. The second tap of a double one does not answer the question that has just come up.
 */
import { describe, expect, it, vi } from "vitest";
import type { LevelStep } from "../lib/types";
import { createLevelTest, createLevelTests, type LevelTest, levelQuestion, SKIP } from "./level-test";

let now = 0;
const clock = { now: () => now };
/** `send` gets the answers, as the server does. */
const api = (send: (answers: string) => Promise<LevelStep>) => ({
  levelStep: (_: string, answers: string) => send(answers),
});
const open = (send: (answers: string) => Promise<LevelStep>) => createLevelTest({ api: api(send), clock }, "de");
const asked = (test: LevelTest) => levelQuestion(test.get())?.id;

const block = (name: string): LevelStep => ({
  status: "ask",
  questions: [1, 2, 3, 4, 5, 6].map((n) => ({ id: `${name}${n}`, sentence: "a ___", options: ["x", "y", "z"] })),
});

async function answer(test: LevelTest, given: string): Promise<void> {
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
    const test = open(send);
    await test.load();
    expect(asked(test)).toBe("a1");
    await answer(test, "01x201");
    expect(asked(test)).toBe("b1");
    await answer(test, "000000");
    expect(test.get().outcome).toEqual(done);
    expect(send.mock.calls.map(([answers]) => answers)).toEqual(["", "01x201", "01x201000000"]);
  });

  it("forgets the next level when an answer before it is taken back", async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(block("a"))
      .mockResolvedValueOnce(block("b"))
      .mockResolvedValueOnce(block("c"));
    const test = open(send);
    await test.load();
    await answer(test, "000000");
    test.back();
    expect(asked(test)).toBe("a6");
    await answer(test, "x");
    expect(send).toHaveBeenLastCalledWith("00000x");
    expect(asked(test)).toBe("c1");
  });

  it("keeps the answers when the connection is lost", async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(block("a"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(block("b"));
    const test = open(send);
    await test.load();
    await answer(test, "000000");
    expect(test.get().failed).toBe(true);
    await test.load();
    expect(send).toHaveBeenLastCalledWith("000000");
    expect(test.get().failed).toBe(false);
    expect(asked(test)).toBe("b1");
  });

  it("goes on where it was left, and starts anew once it has ended", async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(block("a"))
      .mockResolvedValueOnce({ status: "done", title: "Between", text: "…" });
    const tests = createLevelTests({ api: api(send), clock });
    const left = tests.of("de");
    await left.load();
    await answer(left, "01");
    expect(asked(tests.of("en"))).toBeUndefined();
    const again = tests.of("de");
    expect(asked(again)).toBe("a3");
    await answer(again, "0000");
    expect(asked(tests.of("de"))).toBeUndefined();
  });

  it("takes a double tap for one answer", async () => {
    const test = open(vi.fn().mockResolvedValue(block("a")));
    await test.load();
    now = 1000;
    test.shown();
    now += 100;
    await test.choose(0);
    expect(asked(test)).toBe("a1");
    now += 300;
    await test.choose(0);
    expect(asked(test)).toBe("a2");
  });
});
