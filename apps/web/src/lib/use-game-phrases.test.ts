/**
 * Spec — saving the phrases of "Run by the phrase" and "Word slope" after a game:
 *
 * 1. A phrase the dictionary already has is marked saved; without that answer every phrase still offers Save.
 * 2. A second press while the first is on its way saves once.
 * 3. It shows as saved at the press; the server's answer is not waited for.
 * 4. A failed save is taken back, told at its phrase and can be tried again; other phrases stay as they were.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ savedGamePhrases: vi.fn(), saveGamePhrase: vi.fn() }));
vi.mock("../platform/learn-api", () => ({ learnApi: server }));
vi.mock("../vue/practice-log", () => ({ practiceStep: () => undefined }));
const { useGamePhrases } = await import("./use-game-phrases");

beforeEach(() => {
  server.savedGamePhrases.mockReset();
  server.saveGamePhrase.mockReset().mockResolvedValue({ entryId: 1 });
});

describe("the phrases of a finished game", () => {
  it("marks what the dictionary has, and offers everything when that is unknown", async () => {
    const words = useGamePhrases("run");
    server.savedGamePhrases.mockRejectedValueOnce(new Error("offline"));
    await words.lookUp(["a", "b"]);
    expect([...words.saved.value]).toEqual([]);
    server.savedGamePhrases.mockResolvedValueOnce({ ids: ["b"] });
    await words.lookUp(["a", "b"]);
    expect([...words.saved.value]).toEqual(["b"]);
  });

  it("saves a phrase once however often it is pressed", async () => {
    const words = useGamePhrases("slope");
    await Promise.all([words.save("a"), words.save("a"), words.save("b")]);
    await words.save("a");
    expect(server.saveGamePhrase.mock.calls).toEqual([
      ["slope", "a"],
      ["slope", "b"],
    ]);
    expect([...words.saved.value]).toEqual(["a", "b"]);
  });

  it("tells a failure at its phrase and takes another try", async () => {
    const words = useGamePhrases("run");
    server.saveGamePhrase.mockRejectedValueOnce(new Error("offline"));
    const refused = words.save("a");
    expect(words.saved.value.has("a")).toBe(true);
    await refused;
    expect(words.failed.value).toBe("a");
    expect(words.saved.value.has("a")).toBe(false);
    await words.save("a");
    expect(words.failed.value).toBeNull();
    expect(words.saved.value.has("a")).toBe(true);
  });
});
