/**
 * Spec — one visit to the word game, around the engine's own rules (tested in packages/core):
 *
 * 1. Every word played reaches the server once, as solved, helped or skipped.
 * 2. A result the server did not take is kept, said out loud and sent again; a deleted word is dropped.
 * 3. A finished word stays on screen a moment, and nothing can be played meanwhile; a skipped one waits for "Next".
 * 4. Leaving mid-game and coming back the same day resumes it; another day deals a new game but still sends old results.
 * 5. Playing again sends the results first and names the words already played.
 * 6. No playable word is an answer of its own, not an error.
 */
import { createSnakeSession, type SnakeSession } from "@polyglot/core/word-snake";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope } from "vue";
import { ApiError } from "./api";

const server = vi.hoisted(() => ({ snakeGame: vi.fn(), snakeResult: vi.fn() }));
vi.mock("./learn-api", () => ({ learnApi: server }));
vi.mock("./haptics", () => ({ haptic: () => undefined }));

const { useSnakeGame } = await import("./use-snake-game");

const deal = (): SnakeSession =>
  createSnakeSession({
    seed: "test",
    languageCode: "en",
    level: "B1",
    items: [
      { entryId: 11, answer: "give up", clue: "сдаваться", kind: "phrasal_verb" },
      { entryId: 12, answer: "bottle", clue: "бутылка", kind: "word" },
    ],
  });

type Visit = ReturnType<typeof useSnakeGame>;
const scopes: ReturnType<typeof effectScope>[] = [];

function visit(): Visit {
  const scope = effectScope();
  scopes.push(scope);
  return scope.run(useSnakeGame) as Visit;
}

function solve(game: Visit): void {
  for (const cell of game.view.value?.board.path ?? []) game.act({ type: "tap", cell });
}

const settle = () => vi.advanceTimersByTimeAsync(2000);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-21T12:00:00") });
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  });
  server.snakeGame.mockReset().mockImplementation(async () => ({ game: deal() }));
  server.snakeResult.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useSnakeGame", () => {
  it("sends each word once with how it went, then shows the result", async () => {
    const game = visit();
    await game.open();
    solve(game);
    await settle();
    game.act({ type: "hint" });
    solve(game);
    await settle();

    expect(server.snakeResult.mock.calls).toEqual([
      [11, "solved"],
      [12, "helped"],
    ]);
    expect(game.finished.value).toBe(true);
    expect(game.summary.value).toMatchObject({ total: 2, solved: 1, helped: 1 });
  });

  it("holds the finished word on screen and ignores moves until the next one is dealt", async () => {
    const game = visit();
    await game.open();
    solve(game);
    expect(game.view.value).toMatchObject({ index: 0, tone: "solved" });
    game.act({ type: "skip" });
    await settle();
    expect(game.view.value).toMatchObject({ index: 1, tone: "play" });
    expect(server.snakeResult).toHaveBeenCalledTimes(1);
  });

  it("shows the answer of a skipped word until the learner moves on", async () => {
    const game = visit();
    await game.open();
    game.act({ type: "skip" });
    await settle();
    expect(game.view.value).toMatchObject({ index: 0, tone: "answer" });
    expect(game.status.value).toEqual({ kind: "answer", answer: "give up" });
    game.next();
    expect(game.view.value).toMatchObject({ index: 1, tone: "play" });
  });

  it("keeps a result the server did not take and sends it again on retry", async () => {
    server.snakeResult.mockRejectedValueOnce(new Error("offline"));
    const game = visit();
    await game.open();
    solve(game);
    await settle();
    expect(game.saveFailed.value).toBe(true);
    expect(game.unsent.value).toEqual([{ entryId: 11, result: "solved" }]);

    await game.send();
    expect(server.snakeResult).toHaveBeenLastCalledWith(11, "solved");
    expect(game.saveFailed.value).toBe(false);
    expect(game.unsent.value).toEqual([]);
  });

  it("drops the result of a word deleted in the meantime", async () => {
    server.snakeResult.mockRejectedValue(new ApiError(404, { code: "not_found" }));
    const game = visit();
    await game.open();
    solve(game);
    await settle();
    expect(game.unsent.value).toEqual([]);
    expect(game.saveFailed.value).toBe(false);
  });

  it("resumes the unfinished game on the same day without dealing another", async () => {
    const first = visit();
    await first.open();
    solve(first);
    await settle();

    const second = visit();
    await second.open();
    expect(second.view.value).toMatchObject({ index: 1 });
    expect(server.snakeGame).toHaveBeenCalledTimes(1);
  });

  it("deals a new game the next day and still sends yesterday's results", async () => {
    server.snakeResult.mockRejectedValueOnce(new Error("offline"));
    const first = visit();
    await first.open();
    solve(first);
    await settle();

    vi.setSystemTime(new Date("2026-12-22T09:00:00"));
    const second = visit();
    await second.open();
    expect(server.snakeResult).toHaveBeenLastCalledWith(11, "solved");
    expect(second.view.value).toMatchObject({ index: 0 });
    expect(server.snakeGame).toHaveBeenLastCalledWith([]);
  });

  it("asks for other words first when playing again", async () => {
    const game = visit();
    await game.open();
    game.act({ type: "skip" });
    game.next();
    game.act({ type: "skip" });
    game.next();
    await game.deal();
    expect(server.snakeGame).toHaveBeenLastCalledWith([11, 12]);
    expect(server.snakeResult).toHaveBeenCalledTimes(2);
  });

  it("tells an empty dictionary from a failure", async () => {
    server.snakeGame.mockResolvedValueOnce({ game: null });
    const empty = visit();
    await empty.open();
    expect(empty.phase.value).toBe("empty");

    server.snakeGame.mockRejectedValueOnce(new Error("offline"));
    const failed = visit();
    await failed.open();
    expect(failed.phase.value).toBe("failed");
  });
});
