/**
 * Spec — the card of help with a word:
 *
 * 1. It shows the word at once and its translation when it comes; a later word is not overwritten by an earlier answer.
 * 2. It saves with the sentence, is shown as saved at once, once, and is taken back when the server refuses.
 * 3. A word the dictionary has is shown as saved.
 * 4. A reached limit, a selection that is no word and a lost connection are told apart.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ lookUp: vi.fn(), saveInBackground: vi.fn() }));
vi.mock("./photo-lookup", () => ({ lookUp: server.lookUp }));
vi.mock("./background-saves", () => ({ saveInBackground: server.saveInBackground }));
const { ApiError } = await import("./api");
const { useWordHelp } = await import("./use-word-help");

let n = 0;
const answer = (text: string, more = {}) => ({
  text,
  sourceLang: "en",
  translation: `(${text})`,
  saved: false,
  canSave: true,
  ...more,
});
const word = () => ({ text: `word${++n}`, lang: "en", context: "The sentence." });

beforeEach(() => {
  server.lookUp.mockReset().mockImplementation(async (text: string) => answer(text));
  server.saveInBackground.mockReset();
});

describe("help with a word", () => {
  it("answers for the last word asked", async () => {
    const help = useWordHelp();
    const [first, second] = [word(), word()];
    let late = (_: unknown) => {};
    server.lookUp.mockImplementationOnce(() => new Promise((resolve) => (late = resolve)));
    const slow = help.ask(first);
    expect(help.word.value).toBe(first);
    expect(help.found.value).toBeNull();
    await help.ask(second);
    late(answer(first.text));
    await slow;
    expect(help.found.value?.text).toBe(second.text);
  });

  it("saves once with the sentence, and takes a refused one back", async () => {
    const help = useWordHelp();
    const asked = word();
    await help.ask(asked);
    help.save();
    help.save();
    expect(help.saved.value).toBe(true);
    expect(server.saveInBackground).toHaveBeenCalledOnce();
    const [words, refuse] = server.saveInBackground.mock.calls[0] ?? [];
    expect(words).toEqual([
      { text: asked.text, sourceLang: "en", translation: `(${asked.text})`, context: "The sentence." },
    ]);
    refuse();
    expect(help.saved.value).toBe(false);
  });

  it("knows a word that is in the dictionary", async () => {
    const help = useWordHelp();
    const asked = word();
    server.lookUp.mockResolvedValueOnce(answer(asked.text, { saved: true }));
    await help.ask(asked);
    expect(help.saved.value).toBe(true);
  });

  it.each([
    [new ApiError(422, { code: "rejected" }), "tooLong", null],
    [new ApiError(422, { code: "unknown_word" }), "unknown", null],
    [new TypeError("offline"), "failed", null],
    [new ApiError(429, { code: "limit", resetAt: "2027-01-01T00:00:00Z" }), null, { resetAt: "2027-01-01T00:00:00Z" }],
  ])("tells what went wrong: %s", async (error, trouble, limit) => {
    const help = useWordHelp();
    server.lookUp.mockRejectedValueOnce(error);
    await help.ask(word());
    expect([help.trouble.value, help.limit.value]).toEqual([trouble, limit]);
  });
});
