/**
 * Spec — what the tile of a game that plays the learner's own words says about them, in one line:
 * 1. Words that wait for review are counted. With none waiting it names whose words are played, never a zero; with no
 *    words saved it says the game brings its own.
 * 2. Known from the last visit it is there from the first frame, an empty line holds the place until then.
 * 3. What was played a moment ago reaches the server first, so the count is not of yesterday. A failure changes nothing.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: string[] = [];
const reviewNext = vi.hoisted(() => vi.fn());
vi.mock("../platform/api", () => ({ api: { reviewNext } }));
vi.mock("../vue/outbox", () => ({ flushOutbox: async () => void calls.push("flush") }));
vi.mock("../vue/i18n", () => ({
  t: (key: string, params?: object) => (params ? `${key} ${JSON.stringify(params)}` : key),
}));

const answer = (dueCount: number, card: object | null) =>
  reviewNext.mockImplementation(async () => {
    calls.push("ask");
    return { dueCount, card };
  });

async function visit() {
  vi.resetModules();
  return (await import("./own-words")).useOwnWords();
}

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  });
  calls.length = 0;
  reviewNext.mockReset();
});

describe("useOwnWords", () => {
  it.each([
    [12, {}, 'web.games.own.due {"count":12}'],
    [0, {}, "web.games.own.saved"],
    [0, null, "web.games.own.starter"],
  ])("with %i waiting and the card %j says %s", async (due, card, line) => {
    answer(due, card);
    const words = await visit();
    expect(words.line.value).toBe("");
    await words.load();
    expect(words.line.value).toBe(line);
    expect(calls).toEqual(["flush", "ask"]);
    expect((await visit()).line.value).toBe(line);
  });

  it("keeps what it knew when the server does not answer", async () => {
    answer(3, {});
    await (await visit()).load();
    reviewNext.mockRejectedValue(new Error("offline"));
    const words = await visit();
    await words.load();
    expect(words.line.value).toContain("3");
  });
});
