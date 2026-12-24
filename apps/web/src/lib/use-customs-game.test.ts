/**
 * Spec — one visit to "Word customs", around the engine's own rules (tested in packages/core):
 *
 * 1. The answer stays until the learner goes on, and a checked passport cannot be answered twice.
 * 2. The picked level is kept and deals a new game on Play; the first visit takes the server's level.
 * 3. Words missed on their first try open the next game, on another day too; getting one right takes it off the list,
 *    but not on the second try of the same game.
 * 4. A word saved from the result list is not offered again.
 * 5. A learner with no set for their languages is told so; a failed deal can be tried again.
 */
import { type CustomsItem, createCustomsSession } from "@polyglot/core/word-customs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ customsGame: vi.fn(), customsSaveWord: vi.fn(), snakeSaveStarter: vi.fn() }));
vi.mock("./learn-api", () => ({ learnApi: server }));
vi.mock("./haptics", () => ({ haptic: () => undefined }));

const { useCustomsGame } = await import("./use-customs-game");

const word = (id: string, forged: CustomsItem["forged"] = null): CustomsItem => ({
  id,
  entryId: null,
  meaning: "верно",
  example: "Right.",
  forged,
  note: "",
});
const dealt = (level = "B1") => ({
  game: {
    session: createCustomsSession([word("fake", { line: "meaning", text: "неверно" }), word("real")]),
    language: "en",
    level,
  },
  audio: "ok",
});

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  });
  vi.resetAllMocks();
  server.customsGame.mockImplementation(async (body: { level?: string }) => dealt(body.level));
});

async function visit() {
  const game = useCustomsGame();
  await game.open();
  return game;
}

describe("a game", () => {
  it("keeps the checked passport until the learner goes on, and takes one answer for it", async () => {
    const game = await visit();
    await game.start();
    game.answer("pass");
    game.answer("meaning");
    expect(game.answered.value).toMatchObject({ item: { id: "fake" }, result: "missed", returns: true });
    expect(game.item.value?.id).toBe("fake");
    game.next();
    expect(game.item.value?.id).toBe("real");
    expect(game.place.value).toBe(2);
  });

  it("opens the next one with the words missed on their first try", async () => {
    const game = await visit();
    await game.start();
    for (const choice of ["pass", "pass", "meaning"] as const) {
      game.answer(choice);
      game.next();
    }
    expect(game.phase.value).toBe("done");
    expect(game.played.value.map(({ result }) => result)).toEqual(["missed", "right"]);

    const later = await visit();
    expect(server.customsGame).toHaveBeenLastCalledWith({ level: "B1", seen: ["real", "fake"], again: ["fake"] });
    await later.start();
    later.answer("meaning");
    await later.again();
    expect(server.customsGame).toHaveBeenLastCalledWith(expect.objectContaining({ again: [] }));
  });
});

describe("the level", () => {
  it("comes from the server at first, then stays as picked and deals anew only when changed", async () => {
    const game = await visit();
    expect(server.customsGame).toHaveBeenCalledWith({ seen: [], again: [] });
    expect(game.level.value).toBe("B1");
    game.pickLevel("C1");
    await game.start();
    expect(server.customsGame).toHaveBeenLastCalledWith({ level: "C1", seen: [], again: [] });
    expect(game.phase.value).toBe("playing");
    expect((await visit()).level.value).toBe("C1");
  });
});

describe("saving", () => {
  it("takes a saved word off the offer", async () => {
    server.customsSaveWord.mockResolvedValue({ entryId: 9 });
    const game = await visit();
    await game.start();
    game.answer("meaning");
    expect(await game.saveWords([{ entryId: null, starterId: "fake", lang: "en" }])).toBe(true);
    expect(server.customsSaveWord).toHaveBeenCalledWith("fake");
    expect(game.unsaved.value).toEqual([]);
  });
});

describe("no game", () => {
  it("says so to a learner of other languages, and lets a failed deal be tried again", async () => {
    server.customsGame.mockResolvedValueOnce({ game: null, audio: "ok" });
    const game = await visit();
    expect(game.phase.value).toBe("unavailable");
    server.customsGame.mockRejectedValueOnce(new Error("offline"));
    await game.open();
    expect(game.phase.value).toBe("failed");
    await game.open();
    expect(game.phase.value).toBe("intro");
  });
});
