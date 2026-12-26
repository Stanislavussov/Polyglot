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
 * 7. Nothing can be played while the game is paused; a page put away pauses it. The press that fed the wrong sweet does not
 *    skip the answer.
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
 * 14. By ear is a choice made before the game and kept; on a plan without pronunciation the game is read, as before.
 *     The word is said as its order comes. Until it sounds nothing is answered, until it is over no time runs. After a
 *     right answer it is not repeated, after a miss it is.
 * 15. A word that cannot be heard (no sound, a failed or a slow load) is shown in writing and the game goes on. It can be
 *     asked for again at any moment, which turns the sound on. A pause cuts the word short and going on repeats it.
 * 16. What was picked instead goes to the server as a word of the studied language, by ear too.
 */
import { createFeedSession, type FeedItem } from "@polyglot/core/word-feed";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientOf, keptIn } from "../../test/client-of";
import type { DayStage } from "../lib/path-stage";
import type { Settings } from "../lib/types";
import type { Client } from "./container";
import { createFeedGame, type FeedGame } from "./feed-game";
import type { GameVoice } from "./game-voice";
import { handOver } from "./missed-words";
import { answersStuck } from "./outbox";
import type { DeviceStorage } from "./ports";

const learnApi = { feedGame: vi.fn(), snakeSaveStarter: vi.fn() };
const requests = { send: vi.fn() };
const voice = vi.hoisted(() => ({
  unlock: vi.fn(),
  prepare: vi.fn(),
  say: vi.fn(),
  hear: vi.fn(),
  hush: vi.fn(),
  close: vi.fn(),
}));
vi.mock("./game-voice", () => ({
  createGameVoice: ({ gameSwitches }: Client, _access: unknown, onSwitch: () => void): GameVoice => {
    gameSwitches.subscribe(onSwitch);
    return voice;
  },
}));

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

let client: Client;
let storage: DeviceStorage;
let now: number;
let between: number;
/** The learner puts the page away. */
let leave: () => void;
const changeSettings = (settings: Partial<Settings>) => client.settings.change(settings as Settings);
async function visit(stage?: DayStage) {
  const game = client.open(createFeedGame, stage);
  await game.open();
  return game;
}
async function win(game: FeedGame) {
  while (game.get().phase === "playing") {
    game.play(0);
    await settle();
  }
}
const settle = () => vi.advanceTimersByTimeAsync(1500);
/** What reached the server: where, and what was said. */
const sent = (path: string) =>
  requests.send.mock.calls.flatMap(([to, body]) => {
    const { at: _, answerId: __, ...said } = body;
    return to.startsWith(path) ? [[to.slice(path.length), said]] : [];
  });

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-23T12:00:00") });
  vi.resetAllMocks();
  storage = keptIn(new Map());
  // No press comes too soon after a miss, but where a test says so.
  now = 0;
  between = 1000;
  const clock = { now: () => (now += between) };
  const presence = {
    follow(listener: (here: boolean) => void) {
      leave = () => listener(false);
      return () => undefined;
    },
  };
  client = clientOf({ learnApi, requests, storage, clock, presence });
  changeSettings({ learningLangs: ["de", "cs"] });
  learnApi.feedGame.mockImplementation(async () => ({ game: deal(), audio: "ok" }));
  requests.send.mockResolvedValue(undefined);
  learnApi.snakeSaveStarter.mockImplementation(async (id: string) => ({ entryId: id === "tree" ? 101 : 102 }));
});
afterEach(() => vi.useRealTimers());

describe("Feed the monster", () => {
  it("is played in the language of the plan it was opened from, with the new words when it is for learning", async () => {
    const asked = () => learnApi.feedGame.mock.calls.at(-1)?.[0];
    (await visit()).pickLanguage("all");
    const planned = await visit({ lang: "cs", task: "learn" });
    expect(planned.language()).toBe("cs");
    expect(asked()).toMatchObject({ language: "cs", unlearnt: true });
    await planned.start();
    await win(planned);
    expect((await visit()).language()).toBe("all");
    expect(asked()).not.toHaveProperty("unlearnt");

    await visit({ lang: "cs", task: "review" });
    expect(asked()).toMatchObject({ language: "cs", learnt: true });
    expect(asked()).not.toHaveProperty("unlearnt");

    planned.pickLanguage("de");
    await planned.again();
    expect(asked()).toMatchObject({ language: "de" });
    // A plan in a language dropped in Settings since then.
    expect((await visit({ lang: "fr", task: "learn" })).language()).toBe("de");
  });

  it("starts on Play, moves on after a right word and waits after a missed one", async () => {
    const game = await visit();
    expect(game.get().phase).toBe("intro");
    game.start();
    game.play(0);
    expect(game.view()).toMatchObject({ index: 0, tone: "fed" });
    await settle();
    game.play(null);
    await settle();
    expect(game.view()).toMatchObject({ index: 1, tone: "missed", choice: null });
    game.next();
    expect(game.view()).toMatchObject({ index: 2, tone: "play" });
  });

  it("asks first for the words missed in another game, until they are fed", async () => {
    handOver(storage, "feed", "cs", [{ entryId: 11 }, { entryId: null, starterId: "house" }]);
    const game = await visit();
    expect(game.language()).toBe("cs");
    const asked = { again: [11], againStarters: ["house"], language: "cs" };
    expect(learnApi.feedGame).toHaveBeenLastCalledWith(expect.objectContaining(asked));

    // Opened again before a word was played.
    const later = await visit();
    expect(learnApi.feedGame).toHaveBeenLastCalledWith(expect.objectContaining(asked));
    later.start();
    later.play(0);
    await settle();
    await later.again();
    expect(learnApi.feedGame).toHaveBeenLastCalledWith(expect.objectContaining({ ...asked, again: [] }));
  });

  it("reports every answer, and a miss with what was picked instead", async () => {
    const game = await visit();
    game.start();
    for (const choice of [0, 0, 1, null]) {
      game.play(choice);
      game.next();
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
    learnApi.feedGame.mockImplementation(async () => ({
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
      game.next();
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
    requests.send.mockClear().mockRejectedValueOnce(new Error("offline"));
    game.play(0);
    await settle();
    expect(answersStuck(client.outbox.get())).toBe(true);
    await visit();
    const [first, second] = requests.send.mock.calls;
    expect(first?.[0]).toBe("/games/feed/words/11");
    expect(second).toEqual(first);
  });

  it("offers the unsaved new words of the last game on the next visit, and only those", async () => {
    const game = await visit();
    game.start();
    await win(game);
    expect(game.get().phase).toBe("done");
    const tree = game.unsaved().find((item) => item.starterId === "tree");
    expect(await game.words.save(tree ? [tree] : [])).toBe(true);

    vi.setSystemTime(new Date("2026-12-25T12:00:00"));
    const later = await visit();
    expect(later.get().fresh.map((item) => item.starterId)).toEqual(["house"]);
    later.start();
    expect(later.get().fresh).toEqual([]);
  });

  it("asks for missed words first on any day, until they are fed", async () => {
    const game = await visit();
    game.start();
    game.play(1);
    game.next();
    vi.setSystemTime(new Date("2026-12-25T12:00:00"));
    const later = await visit();
    expect(learnApi.feedGame).toHaveBeenLastCalledWith({
      seen: [],
      seenStarters: [],
      again: [11],
      againStarters: [],
      language: "de",
      byEar: false,
    });
    later.start();
    later.play(0);
    await settle();
    await visit();
    expect(learnApi.feedGame).toHaveBeenLastCalledWith({
      seen: [11],
      seenStarters: [],
      again: [],
      againStarters: [],
      language: "de",
      byEar: false,
    });
  });

  it("keeps a word missed and fed on its return for the next game, and shows it once, as missed", async () => {
    learnApi.feedGame.mockImplementation(async () => ({
      game: createFeedSession([word({ entryId: 11 }), word({ entryId: 12 }), word({ entryId: 13 })]),
      audio: "ok",
    }));
    const game = await visit();
    game.start();
    for (const choice of [1, 1, 1, 0]) {
      game.play(choice);
      game.next();
    }
    expect(game.get().phase).toBe("done");
    expect(game.played().map(({ item, result }) => [item.entryId, result])).toEqual([
      [11, "missed"],
      [12, "missed"],
      [13, "missed"],
    ]);
    await visit();
    expect(learnApi.feedGame).toHaveBeenLastCalledWith(expect.objectContaining({ again: [12, 13, 11] }));
  });

  it("saves the rest when saving several words failed halfway", async () => {
    const game = await visit();
    game.start();
    await win(game);
    learnApi.snakeSaveStarter
      .mockImplementationOnce(async () => ({ entryId: 101 }))
      .mockRejectedValueOnce(new Error("500"));
    expect(await game.words.save(game.unsaved())).toBe(false);
    expect(game.unsaved().map((item) => item.starterId)).toEqual(["house"]);
    expect(await game.words.save(game.unsaved())).toBe(true);
    expect(learnApi.snakeSaveStarter.mock.calls.map(([id]) => id)).toEqual(["tree", "house", "house"]);
    expect(game.played().every(({ item }) => item.entryId !== null)).toBe(true);
  });

  it("does not go on by the very press that fed the wrong sweet", async () => {
    const game = await visit();
    game.start();
    between = 100;
    game.play(1);
    expect(game.next()).toBe(false);
    expect(game.view()).toMatchObject({ index: 0, tone: "missed" });
    between = 1000;
    expect(game.next()).toBe(true);
  });

  it("plays nothing while paused, by the learner or by a page put away", async () => {
    const game = await visit();
    game.start();
    leave();
    expect(game.get().paused).toBe(true);
    game.play(0);
    expect(game.view()).toMatchObject({ index: 0, tone: "play" });
  });

  it("deals the main language first, then the picked one, and remembers it", async () => {
    const game = await visit();
    expect(learnApi.feedGame).toHaveBeenLastCalledWith(expect.objectContaining({ language: "de" }));
    await game.start();
    expect(learnApi.feedGame).toHaveBeenCalledTimes(1);

    const next = await visit();
    next.pickLanguage("all");
    await next.start();
    expect(learnApi.feedGame).toHaveBeenLastCalledWith(expect.objectContaining({ language: "all" }));
    expect(next.get().phase).toBe("playing");

    expect((await visit()).language()).toBe("all");
    changeSettings({ learningLangs: ["cs"] });
    expect((await visit()).language()).toBe("cs");
  });

  it("opens the next level when one is passed and stays on it when it is failed", async () => {
    const game = await visit();
    await game.start();
    game.play(1);
    game.next();
    await win(game);
    expect([game.get().level, game.get().stars]).toEqual([2, 2]);

    const next = await visit();
    next.setThreeLives(true);
    await next.start();
    expect(next.get().game?.level).toBe(2);
    for (let i = 0; i < 3; i++) {
      next.play(1);
      next.next();
    }
    expect(next.get().phase).toBe("done");
    expect([next.get().level, next.get().stars]).toEqual([2, 2]);
    await next.again();
    expect(next.get().game?.level).toBe(2);
  });

  it("goes on after three misses unless three lives were turned on, and keeps that choice", async () => {
    // What a device kept before there was a choice.
    storage.set("polyglot.feed", JSON.stringify({ level: 3, stars: 7, calm: true }));
    const miss = (game: FeedGame) => {
      game.start();
      for (let i = 0; i < 3; i++) {
        game.play(1);
        game.next();
      }
      return game.get().phase;
    };
    const game = await visit();
    expect([game.get().level, game.get().stars, game.get().calm, game.get().threeLives]).toEqual([3, 7, true, false]);
    expect(miss(game)).toBe("playing");
    game.setThreeLives(true);
    const next = await visit();
    expect(next.get().threeLives).toBe(true);
    expect(miss(next)).toBe("done");
  });

  it("says the asked word after every answer, prepared with its order", async () => {
    const game = await visit();
    expect(voice.unlock).not.toHaveBeenCalled();
    game.start();
    // Before anything is awaited: a promise later iOS no longer counts it as the tap.
    expect(voice.unlock).toHaveBeenCalledTimes(1);
    expect(voice.prepare).toHaveBeenLastCalledWith(expect.objectContaining({ entryId: 11 }));
    expect(voice.say).not.toHaveBeenCalled();
    game.play(1);
    expect(voice.say).toHaveBeenLastCalledWith(expect.objectContaining({ entryId: 11, answer: "right" }));
    game.next();
    expect(voice.prepare).toHaveBeenLastCalledWith(expect.objectContaining({ entryId: 12 }));
    game.play(null);
    expect(voice.say).toHaveBeenLastCalledWith(expect.objectContaining({ entryId: 12 }));
    game.next();
    game.play(0);
    expect(voice.say).toHaveBeenLastCalledWith(expect.objectContaining({ starterId: "tree" }));
    expect(voice.say).toHaveBeenCalledTimes(3);
    voice.hush.mockClear();
    await game.open();
    expect(voice.hush).toHaveBeenCalledTimes(1);
  });

  it("fetches the word on screen when the sound is turned on in the middle of it", async () => {
    const game = await visit();
    client.gameSwitches.turn("voice", false);
    game.start();
    voice.prepare.mockClear();
    client.gameSwitches.turn("voice", true);
    expect(voice.prepare).toHaveBeenLastCalledWith(expect.objectContaining({ entryId: 11 }));
  });

  describe("by ear", () => {
    /** What the monster is doing with each word it was told to say: `starts` and `over` come when a test says so. */
    let said: { entryId: number | null; starts: () => void; over: (whole: boolean) => void }[] = [];
    const heardWord = (over: Partial<FeedItem>) =>
      word({
        byEar: true,
        options: ["верно", "мимо", "не то"].map((text, i) => ({
          text,
          meaning: ["right", "wrong", "other"][i] ?? "",
          lang: "ru",
        })),
        ...over,
      });
    const step = () => vi.advanceTimersByTimeAsync(0);

    beforeEach(() => {
      said = [];
      voice.hear.mockImplementation(
        ({ entryId }: FeedItem, starts: () => void) =>
          new Promise<boolean>((over) => said.push({ entryId, starts, over })),
      );
      learnApi.feedGame.mockImplementation(async ({ byEar }: { byEar: boolean }) => ({
        game: createFeedSession(
          [11, 12, 13, 14].map((entryId) => (byEar ? heardWord({ entryId }) : word({ entryId }))),
        ),
        audio: "ok",
      }));
    });
    async function listen() {
      const game = await visit();
      game.pickWay(true);
      await game.start();
      await step();
      return game;
    }

    it("is off until it is picked, then deals words to hear, and is remembered", async () => {
      const game = await visit();
      expect(game.byEar()).toBe(false);
      expect(learnApi.feedGame).toHaveBeenLastCalledWith(expect.objectContaining({ byEar: false }));
      game.pickWay(true);
      await game.start();
      expect(learnApi.feedGame).toHaveBeenLastCalledWith(expect.objectContaining({ byEar: true }));
      expect(game.view()?.item.byEar).toBe(true);

      const next = await visit();
      expect(next.byEar()).toBe(true);
      learnApi.feedGame.mockClear();
      await next.start();
      expect(learnApi.feedGame).not.toHaveBeenCalled();
    });

    it("is read on a plan without pronunciation, whatever was picked before", async () => {
      learnApi.feedGame.mockImplementation(async () => ({ game: deal(), audio: "locked" }));
      const game = await visit();
      game.pickWay(true);
      expect(game.byEar()).toBe(false);
      learnApi.feedGame.mockClear();
      await game.start();
      expect(learnApi.feedGame).not.toHaveBeenCalled();
      expect(game.get().phase).toBe("playing");
      expect(voice.hear).not.toHaveBeenCalled();
      expect(game.get().speech).toBe("said");
    });

    it("takes no answer before the word sounds and holds the time until it is over", async () => {
      const game = await listen();
      expect(said.map(({ entryId }) => entryId)).toEqual([11]);
      expect(voice.prepare).toHaveBeenCalledWith(expect.objectContaining({ entryId: 12 }));
      expect(game.get().speech).toBe("coming");
      game.play(0);
      expect(game.view()?.tone).toBe("play");
      said[0]?.starts();
      expect(game.get().speech).toBe("speaking");
      said[0]?.over(true);
      await step();
      expect([game.get().speech, game.get().written]).toEqual(["said", false]);
      game.play(0);
      expect(game.view()?.tone).toBe("fed");
      expect(voice.say).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(2500);
      expect(said.map(({ entryId }) => entryId)).toEqual([11, 12]);
    });

    it("can be answered while the word still sounds, and repeats it after a miss", async () => {
      const game = await listen();
      said[0]?.starts();
      game.play(1);
      expect(game.view()?.tone).toBe("missed");
      expect(voice.say).toHaveBeenLastCalledWith(expect.objectContaining({ entryId: 11 }));
      await settle();
      expect(sent("/games/feed/words/")).toEqual([
        ["11", { result: "missed", practice: false, given: "wrong", lang: "de" }],
      ]);
    });

    it("shows the word in writing when it cannot be heard, and goes on", async () => {
      const game = await listen();
      said[0]?.over(false);
      await step();
      expect([game.get().speech, game.get().written]).toEqual(["said", true]);
      game.play(0);
      expect(game.view()?.tone).toBe("fed");
      await vi.advanceTimersByTimeAsync(2500);
      expect([game.get().speech, game.get().written]).toEqual(["coming", false]);
      // Still on its way on a slow network: written meanwhile, and heard when it comes.
      await vi.advanceTimersByTimeAsync(5000);
      expect([game.get().speech, game.get().written]).toEqual(["said", true]);
      said[1]?.starts();
      expect(game.get().speech).toBe("speaking");
    });

    it("writes the words while the sound is off and says them again once asked to", async () => {
      const game = await listen();
      said[0]?.starts();
      client.gameSwitches.turn("voice", false);
      await step();
      expect([game.get().speech, game.get().written]).toEqual(["said", true]);
      game.repeat();
      await step();
      expect(client.gameSwitches.get().voice).toBe(true);
      expect(said.map(({ entryId }) => entryId)).toEqual([11, 11]);
      game.repeat();
      expect(said).toHaveLength(3);
      game.play(1);
      voice.say.mockClear();
      game.repeat();
      expect(voice.say).toHaveBeenCalledTimes(1);
    });

    it("turns the sound on for whoever picks it", async () => {
      const game = await visit();
      client.gameSwitches.turn("voice", false);
      game.pickWay(true);
      expect(client.gameSwitches.get().voice).toBe(true);
    });

    it("falls silent in a pause and says the word anew after it", async () => {
      const game = await listen();
      said[0]?.starts();
      voice.hush.mockClear();
      game.pause();
      await step();
      expect(voice.hush).toHaveBeenCalledTimes(1);
      said[0]?.over(false);
      await step();
      expect(game.get().written).toBe(false);
      game.resume();
      await step();
      expect(said).toHaveLength(2);
    });
  });
});
