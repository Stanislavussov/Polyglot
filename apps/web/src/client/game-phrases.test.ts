/**
 * Spec — saving the phrases of "Run by the phrase" and "Word slope" after a game:
 *
 * 1. A phrase the dictionary already has is marked saved; without that answer every phrase still offers Save.
 * 2. A second press while the first is on its way saves once.
 * 3. It shows as saved at the press; the server's answer is not waited for.
 * 4. A failed save is taken back, told at its phrase and can be tried again; other phrases stay as they were.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGamePhrases } from "./game-phrases";

const learnApi = { savedGamePhrases: vi.fn(), saveGamePhrase: vi.fn() };
const phrase = (id: string) => ({ id, text: id, savable: true });
const phrasesOf = (game: "run" | "slope") =>
  createGamePhrases({ learnApi, practice: { step: () => undefined } }, { game, phrases: [phrase("a"), phrase("b")] });

beforeEach(() => {
  learnApi.savedGamePhrases.mockReset();
  learnApi.saveGamePhrase.mockReset().mockResolvedValue({ entryId: 1 });
});

describe("the phrases of a finished game", () => {
  it("marks what the dictionary has, and offers everything when that is unknown", async () => {
    const words = phrasesOf("run");
    learnApi.savedGamePhrases.mockRejectedValueOnce(new Error("offline"));
    await words.lookUp();
    expect([...words.get().saved]).toEqual([]);
    learnApi.savedGamePhrases.mockResolvedValueOnce({ ids: ["b"] });
    await words.lookUp();
    expect([...words.get().saved]).toEqual(["b"]);
  });

  it("saves a phrase once however often it is pressed", async () => {
    const words = phrasesOf("slope");
    await Promise.all([words.save("a"), words.save("a"), words.save("b")]);
    await words.save("a");
    expect(learnApi.saveGamePhrase.mock.calls).toEqual([
      ["slope", "a"],
      ["slope", "b"],
    ]);
    expect([...words.get().saved]).toEqual(["a", "b"]);
  });

  it("tells a failure at its phrase and takes another try", async () => {
    const words = phrasesOf("run");
    learnApi.saveGamePhrase.mockRejectedValueOnce(new Error("offline"));
    const refused = words.save("a");
    expect(words.get().saved.has("a")).toBe(true);
    await refused;
    expect(words.get().failed).toBe("a");
    expect(words.get().saved.has("a")).toBe(false);
    await words.save("a");
    expect(words.get().failed).toBeNull();
    expect(words.get().saved.has("a")).toBe(true);
  });
});
