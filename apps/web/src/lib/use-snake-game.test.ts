/**
 * Spec — one visit to the word game, around the engine's own rules (tested in packages/core):
 *
 * 1. Every word played reaches the server once, as solved, helped or skipped.
 * 2. A result the server did not take is kept, said out loud and sent again; a deleted word is dropped.
 * 3. A finished or skipped word stays on screen a moment, then the next one comes by itself. A tap or "Skip" brings it at
 *    once and never plays on it. After a miss the very next move counts: nothing makes the learner wait.
 * 4. Leaving mid-game and coming back the same day resumes it; another day deals a new game but still sends old results.
 * 5. Playing again sends the results first and names the words already played.
 * 6. No playable word is an answer of its own, not an error.
 * 7. A finished or skipped word the learner opened waits for them; a chosen language is asked for now and on later days.
 * 8. A ready-made word is reported under its own name; saved from the game, it becomes a dictionary word that can be removed and put back.
 *    Words saved one after another wait their turn: none is lost, none is saved twice.
 * 9. Finished words are kept, the latest first and each once, through new games and other days.
 * 10. The hint's message goes away together with the hint.
 * 11. A game in one language lists only the finished words of that language; a mixed one lists all, each in its own.
 * 12. A kept game with a language no longer studied, or a clue not in the native one, makes way for a new deal.
 * 13. A skip, or a hint that came by itself, on a word not due yet is sent as practice; so is one in a game kept by an
 *     older page, which does not know what is due.
 * 14. A word is said when it is solved or its answer is shown, never after a miss; it is on its way since it came on the
 *     board, and nothing waits for it. The first press wakes the sound, later ones never cut a word short.
 * 15. Opened from the day's plan it is played in the plan's language: a kept game in another one makes way. A language
 *     picked there wins, and one picked earlier is not forgotten.
 * 16. Opened with words missed in another game, it deals them in their language, in place of a game left halfway. A deal that
 *     failed is asked for with them again, the next game without them.
 */
import { createSnakeSession, type SnakeSession } from "@polyglot/core/word-snake";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick } from "vue";
import { ApiError } from "./api";
import { handOver } from "./missed-words";
import type { PlanDeal } from "./path-stage";
import { settings } from "./settings-store";
import type { Settings } from "./types";

const server = vi.hoisted(() => ({ snakeGame: vi.fn(), snakeSaveStarter: vi.fn() }));
const request = vi.hoisted(() => vi.fn());
const dictionary = vi.hoisted(() => ({ removeEntry: vi.fn(), restoreEntry: vi.fn() }));
vi.mock("./learn-api", () => ({ learnApi: server }));
vi.mock("./api", async (original) => ({ ...(await original<typeof import("./api")>()), api: dictionary, request }));
const voice = vi.hoisted(() => ({ unlock: vi.fn(), prepare: vi.fn(), say: vi.fn(), stop: vi.fn() }));
vi.mock("./game-voice", () => ({ useGameVoice: () => voice }));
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

function visit(stage?: PlanDeal): Visit {
  const scope = effectScope();
  scopes.push(scope);
  return scope.run(() => useSnakeGame(stage)) as Visit;
}

function solve(game: Visit): void {
  for (const cell of game.view.value?.board.path ?? []) game.act({ type: "tap", cell });
}

const settle = () => vi.advanceTimersByTimeAsync(2000);
/** Fails only played words, not the steps of the funnel. */
const failAnswers = (error: Error) =>
  request.mockImplementation(async (_method: string, path: string) => {
    if (path.startsWith("/games/")) throw error;
  });
/** What reached the server: where, and what was said. */
const sent = (path = "/games/snake/") =>
  request.mock.calls.flatMap(([, to, body]) => {
    const { at: _, answerId: __, ...said } = body;
    return to.startsWith(path) ? [[to.slice(path.length), said]] : [];
  });

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-21T12:00:00") });
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
  server.snakeGame.mockReset().mockImplementation(async () => ({ game: deal(), audio: "ok" }));
  request.mockReset().mockResolvedValue(undefined);
  for (const call of Object.values(voice)) call.mockReset();
});

afterEach(() => {
  settings.value = null;
  for (const scope of scopes.splice(0)) scope.stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useSnakeGame", () => {
  it("is played in the language of the plan it was opened from, and keeps the learner's own choice", async () => {
    const asked = () => server.snakeGame.mock.calls.at(-1)?.[0].language;
    await visit().playIn("all");
    const planned = visit({ lang: "de", task: "review" });
    await planned.open();
    expect(server.snakeGame).toHaveBeenCalledTimes(2);
    expect(asked()).toBe("de");
    // The words the day counts as repeated come first; away from the plan nothing asks for them.
    expect(server.snakeGame.mock.calls.map(([body]) => body.learnt)).toEqual([undefined, true]);
    await planned.deal();
    expect(asked()).toBe("de");
    const later = visit();
    await later.open();
    await later.deal();
    expect(asked()).toBe("all");

    await planned.playIn("cs");
    await planned.deal();
    expect(asked()).toBe("cs");

    // The fixture deals an English game: one kept in the plan's own language goes on.
    server.snakeGame.mockClear();
    await visit({ lang: "en", task: "review" }).open();
    expect(server.snakeGame).not.toHaveBeenCalled();

    // After a finished day there is a language, but nothing to repeat for the plan.
    await visit({ lang: "de" }).open();
    expect(asked()).toBe("de");
    expect(server.snakeGame.mock.calls.at(-1)?.[0].learnt).toBeUndefined();
  });

  it("deals the words missed in another game, then plays on without them", async () => {
    const left = visit();
    await left.open();
    solve(left);
    await settle();

    handOver("snake", "cs", [{ entryId: 7 }, { entryId: null, starterId: "tree" }]);
    server.snakeGame.mockRejectedValueOnce(new Error("offline"));
    const game = visit();
    await game.open();
    expect(game.phase.value).toBe("failed");
    await game.deal();
    const asked = { seen: [11], seenStarters: [], again: [7], againStarters: ["tree"], language: "cs" };
    expect(server.snakeGame.mock.calls.slice(1)).toEqual([[asked], [asked]]);

    await game.deal();
    expect(server.snakeGame).toHaveBeenLastCalledWith({ seen: [11], seenStarters: [], language: "cs" });
  });

  it("sends each word once with how it went, then shows the result", async () => {
    const game = visit();
    await game.open();
    solve(game);
    await settle();
    game.act({ type: "hint" });
    solve(game);
    await settle();

    expect(sent()).toEqual([
      ["words/11", { result: "solved", practice: false, misses: 0, lang: "en" }],
      ["words/12", { result: "helped", practice: false, misses: 0, lang: "en" }],
    ]);
    expect(sent("/practice/steps").map(([, { step }]) => step)).toEqual(["started", "finished"]);
    expect(game.finished.value).toBe(true);
    expect(game.summary.value).toMatchObject({ total: 2, solved: 1, helped: 1 });
  });

  /** Lets go of a full-length wrong word, as many times as it takes for the hint to come by itself. */
  function missUntilHinted(game: Visit): void {
    while (!game.game.value?.hinted) {
      for (const cell of [...(game.view.value?.board.path ?? [])].reverse()) game.act({ type: "tap", cell });
      vi.advanceTimersByTime(500);
    }
    game.act({ type: "clear" });
  }

  it.each([
    { due: true, practice: false },
    { due: false, practice: true },
    { due: undefined, practice: true },
  ])("sends an automatic hint and a skip as practice = $practice when due = $due", async ({ due, practice }) => {
    server.snakeGame.mockResolvedValue({
      game: { ...deal(), items: deal().items.map((item) => ({ ...item, due })) },
      audio: "ok",
    });
    const game = visit();
    await game.open();
    missUntilHinted(game);
    solve(game);
    await settle();
    game.act({ type: "skip" });
    await settle();
    expect(sent()).toEqual([
      ["words/11", expect.objectContaining({ result: "helped", practice })],
      ["words/12", expect.objectContaining({ result: "skipped", practice })],
    ]);
  });

  it("says a solved word and a shown answer, each fetched while it is played, and nothing on a miss", async () => {
    const said = (entryId: number) => ({ entryId, starterId: undefined, lang: "en" });
    const game = visit();
    await game.open();
    await nextTick();
    expect(voice.prepare).toHaveBeenLastCalledWith(said(11));
    for (const cell of [...(game.view.value?.board.path ?? [])].reverse()) game.act({ type: "tap", cell });
    expect(game.view.value?.tone).toBe("missed");
    expect(voice.say).not.toHaveBeenCalled();

    solve(game);
    expect(voice.say.mock.calls).toEqual([[said(11)]]);
    await nextTick();
    expect(voice.prepare).toHaveBeenLastCalledWith(said(12));
    game.next();
    game.act({ type: "skip" });
    expect(voice.say.mock.calls).toEqual([[said(11)], [said(12)]]);
  });

  it("wakes the sound with one press, as soon as it is on", async () => {
    server.snakeGame.mockResolvedValue({ game: deal(), audio: "ok" });
    const game = visit();
    game.wakeVoice();
    expect(voice.unlock).not.toHaveBeenCalled();
    await game.open();
    game.wakeVoice();
    game.wakeVoice();
    expect(voice.unlock).toHaveBeenCalledTimes(1);
  });

  it("holds the finished word for a moment, then deals the next one by itself", async () => {
    const game = visit();
    await game.open();
    solve(game);
    expect(game.view.value).toMatchObject({ index: 0, tone: "solved" });
    await settle();
    expect(game.view.value).toMatchObject({ index: 1, tone: "play" });
  });

  it.each([
    { type: "skip" },
    { type: "tap", cell: 0 },
  ] as const)("goes on at once, playing nothing, on $type", async (action) => {
    const game = visit();
    await game.open();
    solve(game);
    game.act(action);
    expect(game.view.value).toMatchObject({ index: 1, tone: "play", chain: [] });
    await settle();
    expect(sent()).toHaveLength(1);
  });

  it("shows the answer of a skipped word, then moves on by itself", async () => {
    const game = visit();
    await game.open();
    game.act({ type: "skip" });
    await settle();
    expect(game.view.value).toMatchObject({ index: 0, tone: "answer" });
    expect(game.status.value).toEqual({ kind: "answer", answer: "give up" });
    await settle();
    expect(game.view.value).toMatchObject({ index: 1, tone: "play" });
  });

  it("keeps a skipped word the learner opened", async () => {
    const game = visit();
    await game.open();
    game.act({ type: "skip" });
    game.pause();
    await settle();
    await settle();
    expect(game.view.value).toMatchObject({ index: 0, tone: "answer" });
  });

  it("counts the first letter of a try begun right after a miss", async () => {
    const game = visit();
    await game.open();
    const { path } = game.view.value?.board ?? { path: [] };
    const [first = 0, second = 0] = path;
    const { cells = [] } = game.view.value?.board ?? {};
    const wrong = cells.findIndex((token) => token.type === "letter" && token.value !== cells[first]?.value);
    game.act({ type: "start", cell: wrong });
    for (let cell = 0; cell < cells.length; cell++) game.act({ type: "enter", cell });
    game.act({ type: "release" });
    expect(game.view.value?.tone).toBe("missed");
    game.act({ type: "start", cell: first });
    game.act({ type: "enter", cell: second });
    expect(game.view.value).toMatchObject({ tone: "play", chain: [first, second] });
  });

  it("drops the hint's message together with the hint", async () => {
    const game = visit();
    await game.open();
    const cell = game.view.value?.board.path[2] ?? 0;
    const other = game.view.value?.board.path[0] ?? 0;
    game.act({ type: "tap", cell });
    game.act({ type: "hint" });
    game.act({ type: "clear" });
    expect(game.view.value?.hint).toBeNull();
    expect(game.status.value).toEqual({ kind: "intro" });

    game.act({ type: "hint" });
    game.act({ type: "hint" });
    // As long as before, but another chain.
    game.act({ type: "tap", cell: game.view.value?.board.path[3] ?? other });
    expect(game.view.value?.hint).toBeNull();
    expect(game.status.value).toEqual({ kind: "intro" });
  });

  it("keeps a result the server did not take and sends it again on retry", async () => {
    failAnswers(new Error("offline"));
    const game = visit();
    await game.open();
    solve(game);
    await settle();
    expect(game.saveFailed.value).toBe(true);

    request.mockReset().mockResolvedValue(undefined);
    await game.send();
    expect(sent()).toEqual([["words/11", expect.objectContaining({ result: "solved" })]]);
    expect(game.saveFailed.value).toBe(false);
  });

  it("drops the result of a word deleted in the meantime", async () => {
    failAnswers(new ApiError(404, { code: "not_found" }));
    const game = visit();
    await game.open();
    solve(game);
    await settle();
    expect(game.saveFailed.value).toBe(false);
    await game.send();
    expect(sent()).toHaveLength(1);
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
    failAnswers(new Error("offline"));
    const first = visit();
    await first.open();
    solve(first);
    await settle();

    vi.setSystemTime(new Date("2026-12-22T09:00:00"));
    request.mockReset().mockResolvedValue(undefined);
    const second = visit();
    await second.open();
    expect(sent()).toEqual([["words/11", expect.objectContaining({ result: "solved" })]]);
    expect(second.view.value).toMatchObject({ index: 0 });
    expect(server.snakeGame).toHaveBeenLastCalledWith({ seen: [], seenStarters: [], language: undefined });
  });

  it("asks for other words first when playing again", async () => {
    const game = visit();
    await game.open();
    game.act({ type: "skip" });
    game.next();
    game.act({ type: "skip" });
    game.next();
    await game.deal();
    expect(server.snakeGame).toHaveBeenLastCalledWith({ seen: [11, 12], seenStarters: [], language: undefined });
    expect(sent()).toHaveLength(2);
  });

  it("holds the finished word for as long as the learner looks at it", async () => {
    const game = visit();
    await game.open();
    solve(game);
    game.pause();
    await settle();
    expect(game.view.value).toMatchObject({ index: 0, tone: "solved" });
    game.next();
    expect(game.view.value).toMatchObject({ index: 1, tone: "play" });
  });

  it("asks for the chosen language, and remembers it the next day", async () => {
    const game = visit();
    await game.open();
    await game.playIn("de");
    expect(server.snakeGame).toHaveBeenLastCalledWith(expect.objectContaining({ language: "de" }));

    vi.setSystemTime(new Date("2026-12-22T09:00:00"));
    await visit().open();
    expect(server.snakeGame).toHaveBeenCalledTimes(3);
    expect(server.snakeGame).toHaveBeenLastCalledWith(expect.objectContaining({ language: "de" }));
  });

  it("keeps the finished words through new games and days, each once with its latest result", async () => {
    const game = visit();
    await game.open();
    solve(game);
    await settle();
    game.act({ type: "skip" });
    game.next();
    const words = (v: Visit) => v.history.value.map((w) => [w.item.answer, w.language, w.result]);
    expect(words(game)).toEqual([
      ["bottle", "en", "skipped"],
      ["give up", "en", "solved"],
    ]);

    vi.setSystemTime(new Date("2026-12-22T09:00:00"));
    const next = visit();
    await next.open();
    next.act({ type: "skip" });
    expect(words(next)).toEqual([
      ["give up", "en", "skipped"],
      ["bottle", "en", "skipped"],
    ]);
  });

  it("keeps the words of another language out of a game played in one, and lists all of them in a mix", async () => {
    const game = visit();
    await game.open();
    solve(game);
    await settle();
    const [first, second] = deal().items;
    if (!first || !second) throw new Error("no items");
    const dealIn = (languageCode: string, items = [{ ...first, entryId: 21, answer: "voda" }]) =>
      server.snakeGame.mockResolvedValueOnce({
        game: createSnakeSession({ seed: "t", level: "B1", languageCode, items }),
        audio: "ok",
      });
    const words = () => game.history.value.map((w) => [w.item.answer, w.language]);

    dealIn("cs");
    await game.playIn("cs");
    expect(words()).toEqual([]);
    solve(game);
    expect(words()).toEqual([["voda", "cs"]]);

    dealIn("all", [{ ...second, lang: "de", answer: "Tisch" }]);
    await game.playIn("all");
    expect(server.snakeGame).toHaveBeenLastCalledWith(expect.objectContaining({ language: "all" }));
    solve(game);
    expect(words()).toEqual([
      ["Tisch", "de"],
      ["voda", "cs"],
      ["give up", "en"],
    ]);
  });

  it.each([
    { why: "a language dropped in Settings", learningLangs: ["de"], clueLang: "ru", deals: 2 },
    { why: "a clue in another studied language", learningLangs: ["en", "cs"], clueLang: "cs", deals: 2 },
    { why: "nothing changed", learningLangs: ["en", "cs"], clueLang: "ru", deals: 1 },
  ])("deals $deals game(s) on a second visit: $why", async ({ learningLangs, clueLang, deals }) => {
    const items = deal().items.map((item) => ({ ...item, clueLang }));
    server.snakeGame.mockResolvedValue({ game: { ...deal(), items }, audio: "ok" });
    await visit().open();
    settings.value = { nativeLang: "ru", learningLangs } as Settings;
    await visit().open();
    expect(server.snakeGame).toHaveBeenCalledTimes(deals);
  });

  it("shows the words of a game saved before they were kept", async () => {
    const game = visit();
    await game.open();
    solve(game);
    await settle();
    const { history: _, ...older } = JSON.parse(localStorage.getItem("polyglot.snake") ?? "{}");
    localStorage.setItem("polyglot.snake", JSON.stringify(older));
    const again = visit();
    await again.open();
    expect(again.history.value.map((w) => w.item.answer)).toEqual(["give up"]);
  });

  it("reports a ready-made word under its own name, and turns it into a dictionary word once saved", async () => {
    const [first, ...rest] = deal().items;
    if (!first) throw new Error("no items");
    const items = [{ ...first, entryId: null, starterId: "give up" }, ...rest];
    const game = visit();
    server.snakeGame.mockResolvedValue({ game: { ...deal(), items }, audio: "ok" });
    server.snakeSaveStarter.mockResolvedValue({ entryId: 77 });
    const word = () => game.game.value?.items[0] ?? first;
    await game.open();
    solve(game);
    await vi.advanceTimersByTimeAsync(0);
    expect(sent()).toEqual([
      ["starters/played", { result: "solved", practice: false, misses: 0, id: "give up", language: "en" }],
    ]);
    expect(game.saveState(word())).toBe("unsaved");

    expect(await game.saveWord(word(), "en")).toBe(true);
    expect(server.snakeSaveStarter).toHaveBeenCalledWith("give up", "en");
    expect(game.view.value?.item.entryId).toBe(77);
    expect(game.history.value[0]?.item.entryId).toBe(77);
    expect(game.saveState(word())).toBe("saved");

    await game.removeWord(word());
    expect(dictionary.removeEntry).toHaveBeenCalledWith(77);
    expect(game.saveState(word())).toBe("removed");
    dictionary.restoreEntry.mockRejectedValueOnce(new Error("offline"));
    expect(await game.restoreWord(word())).toBe(false);
    expect(await game.restoreWord(word())).toBe(true);
    expect(game.saveState(word())).toBe("saved");

    await game.deal();
    expect(server.snakeGame).toHaveBeenLastCalledWith(expect.objectContaining({ seenStarters: ["give up"] }));
  });

  it("saves every word pressed one after another, and each of them once", async () => {
    const [first, second, ...rest] = deal().items;
    if (!first || !second) throw new Error("no items");
    const one = { ...first, entryId: null, starterId: "one" };
    const two = { ...second, entryId: null, starterId: "two" };
    server.snakeGame.mockResolvedValue({ game: { ...deal(), items: [one, two, ...rest] }, audio: "ok" });
    server.snakeSaveStarter.mockReset().mockImplementation(async (id: string) => ({ entryId: id === "one" ? 71 : 72 }));
    const game = visit();
    await game.open();
    const kept = await Promise.all([game.saveWord(one, "en"), game.saveWord(one, "en"), game.saveWord(two, "en")]);
    expect(kept).toEqual([true, true, true]);
    expect(server.snakeSaveStarter.mock.calls).toEqual([
      ["one", "en"],
      ["two", "en"],
    ]);
    expect(game.game.value?.items.slice(0, 2).map((item) => item.entryId)).toEqual([71, 72]);
    expect(game.savingWord.value).toBe(false);
  });

  it("tells an empty dictionary from a failure", async () => {
    server.snakeGame.mockResolvedValueOnce({ game: null, audio: "ok" });
    const empty = visit();
    await empty.open();
    expect(empty.phase.value).toBe("empty");

    server.snakeGame.mockRejectedValueOnce(new Error("offline"));
    const failed = visit();
    await failed.open();
    expect(failed.phase.value).toBe("failed");
  });
});
