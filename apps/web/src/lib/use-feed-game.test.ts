/**
 * Spec — one visit to "Feed the monster", around the engine's own rules (tested in packages/core):
 *
 * 1. The game waits for "Play"; a right word leaves by itself, a missed one waits for the learner.
 * 2. Every answer reaches the server: a right one to a word not due as practice, a miss with what was picked instead,
 *    a ready-made word under its own name.
 * 3. A result the server did not take is kept, said out loud and sent again.
 * 4. Ready-made words that were met and not saved are offered on the next visit; saved ones are not.
 * 5. Missed words are asked for first in the next game, on another day too; feeding one takes it off the list.
 * 6. Saving several words keeps those saved before a failure and tries only the rest again.
 * 7. Nothing can be played while the game is paused.
 * 8. The game is in the main language until another choice; the choice is kept and deals a new game on Play.
 *    Opened from the plan of the day, it is in the plan's language and asks for the words to learn.
 * 9. A passed level opens the next one at once and adds its stars; a failed one is played again. Both are kept.
 */
import { createFeedSession, type FeedItem } from "@polyglot/core/word-feed";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick } from "vue";
import type { PathStage } from "./path-stage";

const server = vi.hoisted(() => ({ feedGame: vi.fn(), snakeSaveStarter: vi.fn() }));
const request = vi.hoisted(() => vi.fn());
vi.mock("./api", async (original) => ({ ...(await original<typeof import("./api")>()), request }));
vi.mock("./learn-api", () => ({ learnApi: server }));
vi.mock("./haptics", () => ({ haptic: () => undefined }));

const { settings } = await import("./settings-store");
const { useFeedGame } = await import("./use-feed-game");

const word = (over: Partial<FeedItem>): FeedItem => ({
  entryId: null,
  answer: "right",
  clue: "верно",
  lang: "de",
  due: false,
  options: ["right", "wrong", "other"].map((text) => ({ text, meaning: text, lang: "de" })),
  right: 0,
  ...over,
});
const deal = () =>
  createFeedSession([
    word({ entryId: 11, due: true }),
    word({ entryId: 12 }),
    word({ starterId: "tree" }),
    word({ starterId: "house" }),
    ...Array.from({ length: 11 }, (_, i) => word({ entryId: 20 + i })),
  ]);

const scopes: ReturnType<typeof effectScope>[] = [];
async function visit(stage: PathStage | null = null) {
  const scope = effectScope();
  scopes.push(scope);
  const game = scope.run(() => useFeedGame(stage));
  if (!game) throw new Error("no scope");
  await game.open();
  return game;
}
async function win(game: Awaited<ReturnType<typeof visit>>) {
  while (game.phase.value === "playing") {
    game.play(0);
    await settle();
  }
}
const settle = () => vi.advanceTimersByTimeAsync(1500);
/** What reached the server: where, and what was said. */
const sent = (path: string) =>
  request.mock.calls.flatMap(([, to, body]) => {
    const { at: _, answerId: __, ...said } = body;
    return to.startsWith(path) ? [[to.slice(path.length), said]] : [];
  });

beforeEach(() => {
  settings.value = { learningLangs: ["de", "cs"] } as typeof settings.value;
  vi.useFakeTimers({ now: new Date("2026-12-23T12:00:00") });
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  });
  server.feedGame.mockReset().mockImplementation(async () => ({ game: deal(), audio: "ok" }));
  request.mockReset().mockResolvedValue(undefined);
  server.snakeSaveStarter
    .mockReset()
    .mockImplementation(async (id: string) => ({ entryId: id === "tree" ? 101 : 102 }));
});
afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useFeedGame", () => {
  it("starts on Play, moves on after a right word and waits after a missed one", async () => {
    const game = await visit();
    expect(game.phase.value).toBe("intro");
    game.start();
    game.play(0);
    expect(game.view.value).toMatchObject({ index: 0, tone: "fed" });
    await settle();
    game.play(null);
    await settle();
    expect(game.view.value).toMatchObject({ index: 1, tone: "missed", choice: null });
    game.goOn();
    expect(game.view.value).toMatchObject({ index: 2, tone: "play" });
  });

  it("reports every answer, and a miss with what was picked instead", async () => {
    const game = await visit();
    game.start();
    for (const choice of [0, 0, 1, null]) {
      game.play(choice);
      game.goOn();
    }
    await settle();
    expect(sent("/games/feed/")).toEqual([
      ["words/11", { result: "fed", practice: false, lang: "de" }],
      ["words/12", { result: "fed", practice: true, lang: "de" }],
      ["starters/played", { result: "missed", practice: false, given: "wrong", id: "tree", language: "de" }],
      ["starters/played", { result: "missed", practice: false, id: "house", language: "de" }],
    ]);
  });

  it("reports the start and the end of a game once", async () => {
    const game = await visit();
    expect(sent("/practice/steps")).toEqual([]);
    game.start();
    await win(game);
    expect(sent("/practice/steps").map(([, { step }]) => step)).toEqual(["started", "finished"]);
  });

  it("keeps a result the server did not take and sends the same one again", async () => {
    const game = await visit();
    await game.start();
    await settle();
    request.mockClear().mockRejectedValueOnce(new Error("offline"));
    game.play(0);
    await settle();
    expect(game.saveFailed.value).toBe(true);
    await visit();
    const [first, second] = request.mock.calls;
    expect(first?.[1]).toBe("/games/feed/words/11");
    expect(second).toEqual(first);
  });

  it("offers the unsaved new words of the last game on the next visit, and only those", async () => {
    const game = await visit();
    game.start();
    await win(game);
    expect(game.phase.value).toBe("done");
    const tree = game.unsaved.value.find((item) => item.starterId === "tree");
    expect(await game.saveWords(tree ? [tree] : [])).toBe(true);

    vi.setSystemTime(new Date("2026-12-25T12:00:00"));
    const later = await visit();
    expect(later.fresh.value.map((item) => item.starterId)).toEqual(["house"]);
    later.start();
    expect(later.fresh.value).toEqual([]);
  });

  it("asks for missed words first on any day, until they are fed", async () => {
    const game = await visit();
    game.start();
    game.play(1);
    game.goOn();
    vi.setSystemTime(new Date("2026-12-25T12:00:00"));
    const later = await visit();
    expect(server.feedGame).toHaveBeenLastCalledWith({
      seen: [],
      seenStarters: [],
      again: [11],
      againStarters: [],
      language: "de",
    });
    later.start();
    later.play(0);
    await settle();
    await visit();
    expect(server.feedGame).toHaveBeenLastCalledWith({
      seen: [11],
      seenStarters: [],
      again: [],
      againStarters: [],
      language: "de",
    });
  });

  it("saves the rest when saving several words failed halfway", async () => {
    const game = await visit();
    game.start();
    await win(game);
    server.snakeSaveStarter
      .mockImplementationOnce(async () => ({ entryId: 101 }))
      .mockRejectedValueOnce(new Error("500"));
    expect(await game.saveWords(game.unsaved.value)).toBe(false);
    expect(game.unsaved.value.map((item) => item.starterId)).toEqual(["house"]);
    expect(await game.saveWords(game.unsaved.value)).toBe(true);
    expect(server.snakeSaveStarter.mock.calls.map(([id]) => id)).toEqual(["tree", "house", "house"]);
    expect(game.played.value.every(({ item }) => item.entryId !== null)).toBe(true);
  });

  it("plays nothing while paused", async () => {
    const game = await visit();
    game.start();
    game.paused.value = true;
    game.play(0);
    await nextTick();
    expect(game.view.value).toMatchObject({ index: 0, tone: "play" });
  });

  it("deals the main language first, then the picked one, and remembers it", async () => {
    const game = await visit();
    expect(server.feedGame).toHaveBeenLastCalledWith(expect.objectContaining({ language: "de" }));
    await game.start();
    expect(server.feedGame).toHaveBeenCalledTimes(1);

    const next = await visit();
    next.pickLanguage("all");
    await next.start();
    expect(server.feedGame).toHaveBeenLastCalledWith(expect.objectContaining({ language: "all" }));
    expect(next.phase.value).toBe("playing");

    expect((await visit()).language.value).toBe("all");
    settings.value = { learningLangs: ["cs"] } as typeof settings.value;
    expect((await visit()).language.value).toBe("cs");
  });

  it("opened from the plan, is in its language and asks for the words to learn, until another is picked", async () => {
    settings.value = { learningLangs: ["de", "cs"] } as typeof settings.value;
    const game = await visit({ lang: "cs", task: "learn" });
    expect(server.feedGame).toHaveBeenLastCalledWith(expect.objectContaining({ language: "cs", learn: true }));
    game.pickLanguage("de");
    await game.start();
    expect(server.feedGame.mock.calls.at(-1)?.[0]).not.toHaveProperty("learn");
  });

  it("opens the next level when one is passed and stays on it when it is failed", async () => {
    const game = await visit();
    await game.start();
    game.play(1);
    game.goOn();
    await win(game);
    expect([game.level.value, game.stars.value]).toEqual([2, 2]);

    const next = await visit();
    await next.start();
    expect(next.game.value?.level).toBe(2);
    for (let i = 0; i < 3; i++) {
      next.play(1);
      next.goOn();
    }
    expect(next.phase.value).toBe("done");
    expect([next.level.value, next.stars.value]).toEqual([2, 2]);
    await next.again();
    expect(next.game.value?.level).toBe(2);
  });
});
