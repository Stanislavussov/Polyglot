/**
 * Spec — one visit to "Explain it to the monster":
 *
 * 1. One description a word: checked, guessed or not, it stays on screen until the learner goes on; the box empties as the text is sent. A text not checked
 *    (it says the word, or is in another language) comes back to be mended, unless something new was typed meanwhile.
 * 2. Looking at the translation makes a later guess count as helped, after a reload too.
 * 3. A failed request and a reached limit keep the text and the word.
 * 4. A word cannot be skipped while the monster thinks; an answer to a game already left is dropped.
 *    A word no longer in the account brings a new game.
 * 5. Closing the page mid-game brings the same game back the same day; a finished one is followed by other words, and so
 *    is one left at its first word. The word it was left at does not open the next game, the next day either.
 * 6. A ready-made word saved mid-game is described as a dictionary word from then on.
 * 7. A dealt game counts as started, its last word as finished; coming back to it starts nothing anew.
 * 8. The word is said aloud once its description is judged, and only then: a text not checked, a skipped word and a
 *    failed request stay silent. Going on stops the voice, so it never talks into the next recording.
 * 9. The words nobody guessed, missed or skipped, come first in the list after the game.
 * 10. Closing the page loses no text: what was typed, or sent and not answered yet, is in the box again.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clientOf, keptIn } from "../../test/client-of";
import { ApiError } from "../lib/api-error";
import type { Client } from "./container";
import { createExplainGame, type ExplainGame } from "./explain-game";

const learnApi = { explainGame: vi.fn(), explainWord: vi.fn(), snakeSaveStarter: vi.fn() };
const requests = { send: vi.fn() };
const voice = vi.hoisted(() => ({
  unlock: vi.fn(),
  prepare: vi.fn(),
  say: vi.fn(),
  hush: vi.fn(),
  close: vi.fn(),
}));
vi.mock("./game-voice", () => ({ createGameVoice: () => voice }));

const word = (over: object) => ({ entryId: null, answer: "tree", clue: "дерево", kind: "word", ...over });
const GUESSED = {
  status: "guessed",
  guesses: ["tree"],
  swaps: [],
  helpers: [],
  definition: "a tall plant",
  example: "The tree gives shade.",
};
const MISSED = { ...GUESSED, status: "missed", guesses: ["house"] };

let client: Client;
const steps = () => requests.send.mock.calls.map(([, { mode, step }]) => [mode, step]);

async function visit() {
  const game = client.open(createExplainGame);
  await game.open();
  return game;
}
async function tell(game: ExplainGame, text = "It is tall.") {
  game.type(text);
  await game.tell();
}

beforeEach(() => {
  vi.resetAllMocks();
  requests.send.mockResolvedValue(undefined);
  client = clientOf({ learnApi, requests, storage: keptIn(new Map()) });
  learnApi.explainGame.mockResolvedValue({
    audio: "ok",
    game: {
      languageCode: "en",
      opener: null,
      items: [word({ entryId: 11 }), word({ starterId: "house", answer: "house" })],
    },
  });
  learnApi.explainWord.mockResolvedValue(GUESSED);
});

describe("Explain it to the monster", () => {
  it("keeps a guessed word until the learner goes on, then ends the game", async () => {
    const game = await visit();
    await tell(game);
    expect(learnApi.explainWord).toHaveBeenCalledWith({
      word: { entryId: 11 },
      language: "en",
      description: "It is tall.",
      helped: false,
    });
    expect([game.get().judged, game.index(), game.item()?.entryId]).toEqual([true, 0, 11]);
    game.next();
    expect([game.get().text, game.get().answer, game.index()]).toEqual(["", null, 1]);
    game.skip();
    expect(game.finished()).toBe(true);
    expect(game.played().map((w) => w.result)).toEqual(["skipped", "solved"]);
  });

  it("takes one description a word: a missed one is checked and the game goes on", async () => {
    learnApi.explainWord.mockResolvedValueOnce(MISSED);
    const game = await visit();
    await tell(game);
    expect([game.get().text, game.get().told, game.get().judged, game.index()]).toEqual(["", "It is tall.", true, 0]);
    await tell(game, "It is tall and green.");
    expect(learnApi.explainWord).toHaveBeenCalledTimes(1);
    game.next();
    expect([game.get().text, game.get().answer, game.index()]).toEqual(["", null, 1]);
    expect(game.played().map((w) => w.result)).toEqual(["missed"]);
    expect((await visit()).index()).toBe(1);
  });

  it.each([
    { status: "named", said: "tree" },
    { status: "other_language" },
  ])("keeps a text not checked: $status", async (said) => {
    learnApi.explainWord.mockResolvedValueOnce(said);
    const game = await visit();
    await tell(game, "A tree is tall.");
    expect(game.get().text).toBe("A tree is tall.");
    await tell(game);
    expect(game.played()[0]?.result).toBe("solved");
  });

  it("keeps what was typed while the monster was thinking", async () => {
    let reply: (value: unknown) => void = () => undefined;
    learnApi.explainWord.mockReturnValueOnce(new Promise((resolve) => (reply = resolve)));
    const game = await visit();
    const asked = tell(game);
    expect([game.get().text, game.get().told]).toEqual(["", "It is tall."]);
    game.type("It is tall. It is green.");
    reply({ status: "named", said: "tree" });
    await asked;
    expect(game.get().text).toBe("It is tall. It is green.");
  });

  it("remembers that the translation was looked at, for that word only", async () => {
    (await visit()).help();
    const game = await visit();
    await tell(game);
    expect(learnApi.explainWord).toHaveBeenLastCalledWith(expect.objectContaining({ helped: true }));
    expect(game.played()[0]?.result).toBe("helped");
    await tell(await visit());
    expect(learnApi.explainWord).toHaveBeenLastCalledWith(expect.objectContaining({ helped: false }));
  });

  it("keeps the word and the text when the request fails or the day is used up", async () => {
    const game = await visit();
    learnApi.explainWord.mockRejectedValueOnce(new Error("offline"));
    await tell(game);
    expect([game.get().failed, game.get().busy, game.get().text]).toEqual([true, false, "It is tall."]);
    learnApi.explainWord.mockRejectedValueOnce(new ApiError(429, { code: "limit", resetAt: "2026-12-25T00:00:00Z" }));
    await game.tell();
    expect([game.get().failed, game.get().limit]).toEqual([false, { resetAt: "2026-12-25T00:00:00Z" }]);
    expect(game.index()).toBe(0);
  });

  it("does not skip while the monster thinks, and drops its answer once another game is dealt", async () => {
    let reply: (value: unknown) => void = () => undefined;
    learnApi.explainWord.mockReturnValueOnce(new Promise((resolve) => (reply = resolve)));
    const game = await visit();
    const asked = tell(game);
    game.skip();
    expect(game.index()).toBe(0);
    await game.playIn("de");
    reply(GUESSED);
    await asked;
    expect([game.index(), game.get().answer, game.get().busy]).toEqual([0, null, false]);
  });

  it("deals a new game when the word is gone from the account", async () => {
    learnApi.explainWord.mockRejectedValueOnce(new ApiError(404, { code: "not_found" }));
    const game = await visit();
    await tell(game);
    expect(learnApi.explainGame).toHaveBeenCalledTimes(2);
    expect([game.get().failed, game.get().busy, game.get().phase]).toEqual([false, false, "ready"]);
  });

  it("resumes the day's game, and after a finished one asks for other words", async () => {
    const first = await visit();
    await tell(first);
    const again = await visit();
    expect(learnApi.explainGame).toHaveBeenCalledTimes(1);
    expect(again.index()).toBe(1);
    again.skip();
    await visit();
    expect(learnApi.explainGame).toHaveBeenLastCalledWith({ seen: [11], seenStarters: ["house"], language: undefined });
  });

  it("asks for other words when the game was left at its first one", async () => {
    await visit();
    await visit();
    expect(learnApi.explainGame).toHaveBeenCalledTimes(2);
    expect(learnApi.explainGame).toHaveBeenLastCalledWith({ seen: [11], seenStarters: [], language: undefined });
  });

  it("describes a ready-made word saved mid-game as a dictionary word", async () => {
    learnApi.snakeSaveStarter.mockResolvedValue({ entryId: 40 });
    const game = await visit();
    game.skip();
    const starter = game.item();
    if (!starter) throw new Error("no word");
    await game.words.save([{ ...starter, lang: "en" }]);
    await tell(game);
    expect(learnApi.explainWord).toHaveBeenLastCalledWith(expect.objectContaining({ word: { entryId: 40 } }));
  });

  it("reports a game started once and finished on its last word", async () => {
    await tell(await visit());
    const game = await visit();
    expect(steps()).toEqual([["explain", "started"]]);
    game.skip();
    expect(steps()).toEqual([
      ["explain", "started"],
      ["explain", "finished"],
    ]);
  });

  it("still knows the next day which words were played or skipped", async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 24, 12), toFake: ["Date"] });
    try {
      const game = await visit();
      game.skip();
      game.skip();
      vi.setSystemTime(new Date(2026, 11, 25, 12));
      await visit();
      expect(learnApi.explainGame).toHaveBeenLastCalledWith({
        seen: [11],
        seenStarters: ["house"],
        language: undefined,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ["guessed", GUESSED],
    ["missed", MISSED],
  ])("says a %s word once it is judged, and falls silent when the learner goes on", async (_, said) => {
    let reply: (value: unknown) => void = () => undefined;
    learnApi.explainWord.mockReturnValueOnce(new Promise((resolve) => (reply = resolve)));
    const game = await visit();
    expect(voice.prepare.mock.calls).toEqual([[expect.objectContaining({ entryId: 11, lang: "en" })]]);
    const asked = tell(game);
    // Before the answer: iOS lets sound through only when it starts inside the tap.
    expect(voice.unlock).toHaveBeenCalledOnce();
    expect(voice.say).not.toHaveBeenCalled();
    reply(said);
    await asked;
    expect(voice.say.mock.calls).toEqual([[expect.objectContaining({ entryId: 11, lang: "en" })]]);
    voice.hush.mockClear();
    game.next();
    expect(voice.hush).toHaveBeenCalled();
    expect(voice.prepare).toHaveBeenLastCalledWith(expect.objectContaining({ starterId: "house", lang: "en" }));
  });

  it("stays silent for a text not checked, a failed request and a skipped word", async () => {
    const game = await visit();
    learnApi.explainWord.mockResolvedValueOnce({ status: "named", said: "tree" });
    await tell(game);
    learnApi.explainWord.mockRejectedValueOnce(new Error("offline"));
    await game.tell();
    game.skip();
    expect(voice.say).not.toHaveBeenCalled();
  });

  it("lists the words nobody guessed first", async () => {
    const items = [1, 2, 3, 4].map((entryId) => word({ entryId, answer: `word ${entryId}` }));
    learnApi.explainGame.mockResolvedValue({ audio: "ok", game: { languageCode: "en", opener: null, items } });
    const game = await visit();
    await tell(game);
    game.next();
    game.skip();
    await tell(game);
    game.next();
    learnApi.explainWord.mockResolvedValueOnce(MISSED);
    await tell(game);
    game.next();
    expect(game.played().map((w) => [w.item.entryId, w.result])).toEqual([
      [2, "skipped"],
      [4, "missed"],
      [1, "solved"],
      [3, "solved"],
    ]);
  });

  it("brings back a text typed at the first word and not sent", async () => {
    const left = await visit();
    left.type("It is tall");
    const game = await visit();
    expect([game.item()?.entryId, game.get().text]).toEqual([11, "It is tall"]);
    expect(learnApi.explainGame).toHaveBeenCalledTimes(1);
  });

  it("brings back a text sent and not answered yet, but none once the word is judged", async () => {
    let reply: (value: unknown) => void = () => undefined;
    learnApi.explainWord.mockReturnValueOnce(new Promise((resolve) => (reply = resolve)));
    const left = await visit();
    const asked = tell(left);
    const game = await visit();
    expect([game.item()?.entryId, game.get().text, game.get().busy]).toEqual([11, "It is tall.", false]);
    reply(GUESSED);
    await asked;
    const after = await visit();
    expect([after.index(), after.get().text]).toEqual([1, ""]);
  });
});
