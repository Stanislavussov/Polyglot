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
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./api";

const server = vi.hoisted(() => ({ explainGame: vi.fn(), explainWord: vi.fn(), snakeSaveStarter: vi.fn() }));
vi.mock("./learn-api", () => ({ learnApi: server }));
const steps = vi.hoisted(() => vi.fn());
vi.mock("./practice-log", () => ({ practiceStep: steps }));
vi.mock("./haptics", () => ({ haptic: () => undefined }));

const { useExplainGame } = await import("./use-explain-game");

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

async function visit() {
  const game = useExplainGame();
  await game.open();
  return game;
}
async function tell(game: Awaited<ReturnType<typeof visit>>, text = "It is tall.") {
  game.text.value = text;
  await game.tell();
}

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
  });
  vi.resetAllMocks();
  server.explainGame.mockResolvedValue({
    audio: "ok",
    game: { languageCode: "en", opener: null, items: [word({ entryId: 11 }), word({ starterId: "house" })] },
  });
  server.explainWord.mockResolvedValue(GUESSED);
});

describe("useExplainGame", () => {
  it("keeps a guessed word until the learner goes on, then ends the game", async () => {
    const game = await visit();
    await tell(game);
    expect(server.explainWord).toHaveBeenCalledWith({
      word: { entryId: 11 },
      language: "en",
      description: "It is tall.",
      helped: false,
    });
    expect([game.judged.value, game.index.value, game.item.value?.entryId]).toEqual([true, 0, 11]);
    game.next();
    expect([game.text.value, game.answer.value, game.index.value]).toEqual(["", null, 1]);
    game.skip();
    expect(game.finished.value).toBe(true);
    expect(game.played.value.map((w) => w.result)).toEqual(["solved", "skipped"]);
  });

  it("takes one description a word: a missed one is checked and the game goes on", async () => {
    server.explainWord.mockResolvedValueOnce(MISSED);
    const game = await visit();
    await tell(game);
    expect([game.text.value, game.told.value, game.judged.value, game.index.value]).toEqual([
      "",
      "It is tall.",
      true,
      0,
    ]);
    await tell(game, "It is tall and green.");
    expect(server.explainWord).toHaveBeenCalledTimes(1);
    game.next();
    expect([game.text.value, game.answer.value, game.index.value]).toEqual(["", null, 1]);
    expect(game.played.value.map((w) => w.result)).toEqual(["missed"]);
    expect((await visit()).index.value).toBe(1);
  });

  it.each([
    { status: "named", said: "tree" },
    { status: "other_language" },
  ])("keeps a text not checked: $status", async (said) => {
    server.explainWord.mockResolvedValueOnce(said);
    const game = await visit();
    await tell(game, "A tree is tall.");
    expect(game.text.value).toBe("A tree is tall.");
    await tell(game);
    expect(game.played.value[0]?.result).toBe("solved");
  });

  it("keeps what was typed while the monster was thinking", async () => {
    let reply: (value: unknown) => void = () => undefined;
    server.explainWord.mockReturnValueOnce(new Promise((resolve) => (reply = resolve)));
    const game = await visit();
    const asked = tell(game);
    expect([game.text.value, game.told.value]).toEqual(["", "It is tall."]);
    game.text.value = "It is tall. It is green.";
    reply({ status: "named", said: "tree" });
    await asked;
    expect(game.text.value).toBe("It is tall. It is green.");
  });

  it("remembers that the translation was looked at, for that word only", async () => {
    (await visit()).help();
    const game = await visit();
    await tell(game);
    expect(server.explainWord).toHaveBeenLastCalledWith(expect.objectContaining({ helped: true }));
    expect(game.played.value[0]?.result).toBe("helped");
    await tell(await visit());
    expect(server.explainWord).toHaveBeenLastCalledWith(expect.objectContaining({ helped: false }));
  });

  it("keeps the word and the text when the request fails or the day is used up", async () => {
    const game = await visit();
    server.explainWord.mockRejectedValueOnce(new Error("offline"));
    await tell(game);
    expect([game.failed.value, game.busy.value, game.text.value]).toEqual([true, false, "It is tall."]);
    server.explainWord.mockRejectedValueOnce(new ApiError(429, { code: "limit", resetAt: "2026-12-25T00:00:00Z" }));
    await game.tell();
    expect([game.failed.value, game.limit.value]).toEqual([false, { resetAt: "2026-12-25T00:00:00Z" }]);
    expect(game.index.value).toBe(0);
  });

  it("does not skip while the monster thinks, and drops its answer once another game is dealt", async () => {
    let reply: (value: unknown) => void = () => undefined;
    server.explainWord.mockReturnValueOnce(new Promise((resolve) => (reply = resolve)));
    const game = await visit();
    const asked = tell(game);
    game.skip();
    expect(game.index.value).toBe(0);
    await game.playIn("de");
    reply(GUESSED);
    await asked;
    expect([game.index.value, game.answer.value, game.busy.value]).toEqual([0, null, false]);
  });

  it("deals a new game when the word is gone from the account", async () => {
    server.explainWord.mockRejectedValueOnce(new ApiError(404, { code: "not_found" }));
    const game = await visit();
    await tell(game);
    expect(server.explainGame).toHaveBeenCalledTimes(2);
    expect([game.failed.value, game.busy.value, game.phase.value]).toEqual([false, false, "ready"]);
  });

  it("resumes the day's game, and after a finished one asks for other words", async () => {
    const first = await visit();
    await tell(first);
    const again = await visit();
    expect(server.explainGame).toHaveBeenCalledTimes(1);
    expect(again.index.value).toBe(1);
    again.skip();
    await visit();
    expect(server.explainGame).toHaveBeenLastCalledWith({ seen: [11], seenStarters: ["house"], language: undefined });
  });

  it("asks for other words when the game was left at its first one", async () => {
    await visit();
    await visit();
    expect(server.explainGame).toHaveBeenCalledTimes(2);
    expect(server.explainGame).toHaveBeenLastCalledWith({ seen: [11], seenStarters: [], language: undefined });
  });

  it("describes a ready-made word saved mid-game as a dictionary word", async () => {
    server.snakeSaveStarter.mockResolvedValue({ entryId: 40 });
    const game = await visit();
    game.skip();
    const starter = game.item.value;
    if (!starter) throw new Error("no word");
    await game.saveWord(starter, "en");
    await tell(game);
    expect(server.explainWord).toHaveBeenLastCalledWith(expect.objectContaining({ word: { entryId: 40 } }));
  });

  it("reports a game started once and finished on its last word", async () => {
    await tell(await visit());
    const game = await visit();
    expect(steps.mock.calls).toEqual([["explain", "started"]]);
    game.skip();
    expect(steps.mock.calls).toEqual([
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
      expect(server.explainGame).toHaveBeenLastCalledWith({ seen: [11], seenStarters: ["house"], language: undefined });
    } finally {
      vi.useRealTimers();
    }
  });
});
