/**
 * Spec — one visit to "Feed the monster", around the engine's own rules (tested in packages/core):
 *
 * 1. The game waits for "Play"; a right word leaves by itself, a missed one waits for the learner.
 * 2. Every answer reaches the server: a right or a late one to a word not due as practice, since neither shows that the
 *    word was forgotten, a wrong pick with what was picked instead, a ready-made word under its own name.
 *    A word is graded once a game: after that, what it is answered on its return is practice too.
 * 3. A result the server did not take is kept, said out loud and sent again.
 * 4. Ready-made words that were met and not saved are offered on the next visit; saved ones are not.
 * 5. Missed words are asked for first in the next game, on another day too; feeding one there takes it off the list,
 *    feeding it on its return in the same game does not. After the game such a word is one row, a missed one.
 * 6. Saving several words keeps those saved before a failure and tries only the rest again.
 * 7. Nothing can be played while the game is paused.
 * 8. The game is in the main language until another choice; the choice is kept and deals a new game on Play.
 * 9. A passed level opens the next one at once and adds its stars; a failed one is played again. Both are kept.
 * 10. Three misses end nothing until the learner turns three lives on; the choice is kept, and what a device saved
 *     before there was one still works.
 * 11. The asked word is prepared when its order comes and said once answered, right or missed, never the wrong option.
 *     Sound is unlocked inside the tap that starts the game, and stops on leaving.
 * 12. Opened from the day's plan it is played in the plan's language, and to learn the new words it asks for those never
 *     recalled yet. A language picked there wins, and one picked earlier is not forgotten.
 * 13. Opened with words missed in another game, it asks for them first, in their language, and they stay on the list until
 *     fed, as its own missed ones do.
 */
import { createFeedSession, type FeedItem } from "@polyglot/core/word-feed";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick } from "vue";

const server = vi.hoisted(() => ({ feedGame: vi.fn(), snakeSaveStarter: vi.fn() }));
const request = vi.hoisted(() => vi.fn());
vi.mock("./api", async (original) => ({ ...(await original<typeof import("./api")>()), request }));
vi.mock("./learn-api", () => ({ learnApi: server }));
vi.mock("./haptics", () => ({ haptic: () => undefined }));
const voice = vi.hoisted(() => ({ unlock: vi.fn(), prepare: vi.fn(), say: vi.fn(), stop: vi.fn() }));
vi.mock("./game-voice", () => ({ useGameVoice: () => voice }));

type DayStage = import("./path-stage").DayStage;
const { handOver } = await import("./missed-words");
const { settings } = await import("./settings-store");
const { useFeedGame } = await import("./use-feed-game");
const { gameVoiceOn } = await import("./word-game-settings");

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
async function visit(stage?: DayStage) {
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
    removeItem: (key: string) => store.delete(key),
  });
  server.feedGame.mockReset().mockImplementation(async () => ({ game: deal(), audio: "ok" }));
  request.mockReset().mockResolvedValue(undefined);
  gameVoiceOn.value = true;
  for (const call of Object.values(voice)) call.mockReset();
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
  it("is played in the language of the plan it was opened from, with the new words when it is for learning", async () => {
    const asked = () => server.feedGame.mock.calls.at(-1)?.[0];
    (await visit()).pickLanguage("all");
    await nextTick();
    const planned = await visit({ lang: "cs", task: "learn" });
    expect(planned.language.value).toBe("cs");
    expect(asked()).toMatchObject({ language: "cs", unlearnt: true });
    await planned.start();
    await win(planned);
    expect((await visit()).language.value).toBe("all");
    expect(asked()).not.toHaveProperty("unlearnt");

    await visit({ lang: "cs", task: "review" });
    expect(asked()).toMatchObject({ language: "cs" });
    expect(asked()).not.toHaveProperty("unlearnt");

    planned.pickLanguage("de");
    await planned.again();
    expect(asked()).toMatchObject({ language: "de" });
    // A plan in a language dropped in Settings since then.
    expect((await visit({ lang: "fr", task: "learn" })).language.value).toBe("de");
  });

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

  it("asks first for the words missed in another game, until they are fed", async () => {
    handOver("feed", "cs", [{ entryId: 11 }, { entryId: null, starterId: "house" }]);
    const game = await visit();
    expect(game.language.value).toBe("cs");
    const asked = { again: [11], againStarters: ["house"], language: "cs" };
    expect(server.feedGame).toHaveBeenLastCalledWith(expect.objectContaining(asked));

    // Opened again before a word was played.
    const later = await visit();
    expect(server.feedGame).toHaveBeenLastCalledWith(expect.objectContaining(asked));
    later.start();
    later.play(0);
    await settle();
    await later.again();
    expect(server.feedGame).toHaveBeenLastCalledWith(expect.objectContaining({ ...asked, again: [] }));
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

  it("only records a late answer to a word not due, and grades a wrong pick and any miss of a due word", async () => {
    server.feedGame.mockImplementation(async () => ({
      game: createFeedSession([
        word({ entryId: 11, due: true }),
        ...[12, 13, 14, 15].map((entryId) => word({ entryId })),
      ]),
      audio: "ok",
    }));
    const game = await visit();
    game.start();
    // All five are missed; on their return they are fed, late, wrong after a late one, and wrong twice.
    for (const choice of [null, null, null, 1, 1, 0, null, 1, 1]) {
      game.play(choice);
      game.goOn();
    }
    await settle();
    expect(sent("/games/feed/words/").map(([id, { result, practice }]) => [id, result, practice])).toEqual([
      ["11", "missed", false],
      ["12", "missed", true],
      ["13", "missed", true],
      ["14", "missed", false],
      ["15", "missed", false],
      ["11", "fed", true],
      ["12", "missed", true],
      ["13", "missed", false],
      ["14", "missed", true],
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

  it("keeps a word missed and fed on its return for the next game, and shows it once, as missed", async () => {
    server.feedGame.mockImplementation(async () => ({
      game: createFeedSession([word({ entryId: 11 }), word({ entryId: 12 }), word({ entryId: 13 })]),
      audio: "ok",
    }));
    const game = await visit();
    game.start();
    for (const choice of [1, 1, 1, 0]) {
      game.play(choice);
      game.goOn();
    }
    expect(game.phase.value).toBe("done");
    expect(game.played.value.map(({ item, result }) => [item.entryId, result])).toEqual([
      [11, "missed"],
      [12, "missed"],
      [13, "missed"],
    ]);
    await visit();
    expect(server.feedGame).toHaveBeenLastCalledWith(expect.objectContaining({ again: [12, 13, 11] }));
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

  it("opens the next level when one is passed and stays on it when it is failed", async () => {
    const game = await visit();
    await game.start();
    game.play(1);
    game.goOn();
    await win(game);
    expect([game.level.value, game.stars.value]).toEqual([2, 2]);

    const next = await visit();
    next.threeLives.value = true;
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

  it("goes on after three misses unless three lives were turned on, and keeps that choice", async () => {
    // What a device kept before there was a choice.
    localStorage.setItem("polyglot.feed", JSON.stringify({ level: 3, stars: 7, calm: true }));
    const miss = (game: Awaited<ReturnType<typeof visit>>) => {
      game.start();
      for (let i = 0; i < 3; i++) {
        game.play(1);
        game.goOn();
      }
      return game.phase.value;
    };
    const game = await visit();
    expect([game.level.value, game.stars.value, game.calm.value, game.threeLives.value]).toEqual([3, 7, true, false]);
    expect(miss(game)).toBe("playing");
    game.threeLives.value = true;
    await nextTick();
    const next = await visit();
    expect(next.threeLives.value).toBe(true);
    expect(miss(next)).toBe("done");
  });

  it("says the asked word after every answer, prepared with its order", async () => {
    const game = await visit();
    expect(voice.unlock).not.toHaveBeenCalled();
    game.start();
    // Before anything is awaited: a promise later iOS no longer counts it as the tap.
    expect(voice.unlock).toHaveBeenCalledTimes(1);
    await nextTick();
    expect(voice.prepare).toHaveBeenLastCalledWith(expect.objectContaining({ entryId: 11 }));
    expect(voice.say).not.toHaveBeenCalled();
    game.play(1);
    expect(voice.say).toHaveBeenLastCalledWith(expect.objectContaining({ entryId: 11, answer: "right" }));
    game.goOn();
    await nextTick();
    expect(voice.prepare).toHaveBeenLastCalledWith(expect.objectContaining({ entryId: 12 }));
    game.play(null);
    expect(voice.say).toHaveBeenLastCalledWith(expect.objectContaining({ entryId: 12 }));
    game.goOn();
    game.play(0);
    expect(voice.say).toHaveBeenLastCalledWith(expect.objectContaining({ starterId: "tree" }));
    expect(voice.say).toHaveBeenCalledTimes(3);
    voice.stop.mockClear();
    await game.open();
    expect(voice.stop).toHaveBeenCalledTimes(1);
  });

  it("fetches the word on screen when the sound is turned on in the middle of it", async () => {
    const game = await visit();
    gameVoiceOn.value = false;
    game.start();
    await nextTick();
    voice.prepare.mockClear();
    gameVoiceOn.value = true;
    await nextTick();
    expect(voice.prepare).toHaveBeenLastCalledWith(expect.objectContaining({ entryId: 11 }));
  });
});
