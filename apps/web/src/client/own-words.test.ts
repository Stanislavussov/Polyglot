/**
 * Spec — what the tile of a game that plays the learner's own words says about them, in one line:
 * 1. Words that wait for review are counted. With none waiting it names whose words are played, never a zero; with no
 *    words saved it says the game brings its own.
 * 2. Known from the last visit it is there from the first frame, an empty line holds the place until then.
 * 3. What was played a moment ago reaches the server first, so the count is not of yesterday. A failure changes nothing.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { keptIn } from "../../test/client-of";
import { createOwnWords } from "./own-words";

const calls: string[] = [];
const reviewNext = vi.fn();
const kept = new Map<string, string>();
const answer = (dueCount: number, card: object | null) =>
  reviewNext.mockImplementation(async () => {
    calls.push("ask");
    return { dueCount, card };
  });

const visit = () =>
  createOwnWords({
    api: { reviewNext },
    language: { t: (key, params) => (params ? `${key} ${JSON.stringify(params)}` : key) },
    outbox: { flush: async () => void calls.push("flush") },
    storage: keptIn(kept),
  });

beforeEach(() => {
  kept.clear();
  calls.length = 0;
  reviewNext.mockReset();
});

describe("the line about the learner's own words", () => {
  it.each([
    [12, {}, 'web.games.own.due {"count":12}'],
    [0, {}, "web.games.own.saved"],
    [0, null, "web.games.own.starter"],
  ])("with %i waiting and the card %j says %s", async (due, card, line) => {
    answer(due, card);
    const words = visit();
    expect(words.line()).toBe("");
    await words.load();
    expect(words.line()).toBe(line);
    expect(calls).toEqual(["flush", "ask"]);
    expect(visit().line()).toBe(line);
  });

  it("keeps what it knew when the server does not answer", async () => {
    answer(3, {});
    await visit().load();
    reviewNext.mockRejectedValue(new Error("offline"));
    const words = visit();
    await words.load();
    expect(words.line()).toContain("3");
  });
});
