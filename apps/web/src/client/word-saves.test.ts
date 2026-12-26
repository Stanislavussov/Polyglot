/**
 * Spec — words saved behind the learner's back, after the screen has already said "saved".
 *
 * 1. At most three requests run at once; the rest follow by themselves. Nothing is said while all goes well.
 * 2. A word the server refuses is given back, and one message names every such word.
 * 3. A reached limit stops the rest without asking for each.
 * 4. A cut connection is tried once more.
 * 5. When the page is hidden, everything that still waits is sent at once.
 * 6. Two batches refused together are named in one message, and no confirmation hides it.
 * 7. A word saved before its translation came is looked up first: its language is the one found, and no word is no card.
 * 8. A save whose answer the page did not live to hear is asked again on the next page.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../lib/api-error";
import type { Me } from "../lib/types";
import { createToasts, type Toasts } from "./toasts";
import { createWordSaves, type WordSaves } from "./word-saves";

const send = vi.fn();
const lookup = vi.fn();
const stored = new Map<string, string>();
let toasts: Toasts;
let saves: WordSaves;
let hide: () => void;

const words = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ text: `w${i}`, sourceLang: "en", translation: "x" }));
const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  send.mockReset().mockResolvedValue({ entryId: 1 });
  lookup.mockReset();
  stored.clear();
  toasts = createToasts();
  saves = createWordSaves({
    api: { photoSave: send, photoLookup: lookup },
    language: { t: (key, params) => `${key} ${JSON.stringify(params ?? {})}`, code: () => "en" },
    learner: { get: () => ({ me: { id: 7 } as Me }) },
    presence: {
      follow(listener) {
        hide = () => listener(false);
        return () => undefined;
      },
    },
    toasts,
    visit: {
      get: (key) => stored.get(key) ?? null,
      set: (key, value) => (value === null ? stored.delete(key) : !!stored.set(key, value)),
    },
  });
});
afterEach(() => vi.useRealTimers());

describe("createWordSaves", () => {
  it("sends three at a time until all are saved, and stays quiet", async () => {
    const answers: (() => void)[] = [];
    send.mockImplementation(() => new Promise((resolve) => answers.push(() => resolve({ entryId: 1 }))));
    const onFailed = vi.fn();
    saves.save(words(5), onFailed);
    expect(send).toHaveBeenCalledTimes(3);
    answers[0]!();
    await flush();
    expect(send).toHaveBeenCalledTimes(4);
    for (let i = 1; i < 5; i++) {
      answers[i]!();
      await flush();
    }
    expect(send).toHaveBeenCalledTimes(5);
    expect(onFailed).not.toHaveBeenCalled();
    expect(toasts.get().message).toBeNull();
  });

  it("gives a refused word back and names it", async () => {
    send.mockRejectedValueOnce(new ApiError(422, { code: "cannot_save" }));
    const onFailed = vi.fn();
    const list = words(2);
    saves.save(list, onFailed);
    await flush();
    expect(onFailed.mock.calls.map(([word]) => word)).toEqual([list[0]]);
    expect(toasts.get().message).toContain("w0");
    expect(toasts.get().message).not.toContain("w1");
  });

  it("stops at the limit", async () => {
    send.mockRejectedValue(new ApiError(429, { code: "limit", resetAt: "2027-01-01T00:00:00Z" }));
    const onFailed = vi.fn();
    saves.save(words(8), onFailed);
    await flush();
    expect(send).toHaveBeenCalledTimes(3);
    expect(onFailed).toHaveBeenCalledTimes(8);
  });

  it("tries a cut connection once more", async () => {
    send.mockRejectedValueOnce(new TypeError("Load failed"));
    const onFailed = vi.fn();
    saves.save(words(1), onFailed);
    await vi.advanceTimersByTimeAsync(5000);
    expect(send).toHaveBeenCalledTimes(2);
    expect(onFailed).not.toHaveBeenCalled();
  });

  it("names the refused words of two batches in one message that nothing hides", async () => {
    send.mockRejectedValue(new ApiError(422, { code: "cannot_save" }));
    saves.save([{ text: "one", sourceLang: "en", translation: "x" }], vi.fn());
    saves.save([{ text: "two", sourceLang: "en", translation: "x" }], vi.fn());
    await flush();
    toasts.done("saved");
    expect(toasts.get().message).toContain("one, two");
  });

  it("looks a word up before saving it when its translation has not come", async () => {
    lookup.mockResolvedValueOnce({ text: "okno", sourceLang: "cs", translation: "window" });
    saves.save([{ text: "okno", sourceLang: "de", translation: "" }], vi.fn());
    await flush();
    expect(send).toHaveBeenCalledWith("okno", "cs");

    send.mockClear();
    lookup.mockRejectedValueOnce(new ApiError(422, { code: "unknown_word" }));
    const onFailed = vi.fn();
    saves.save([{ text: "xqz", sourceLang: "de", translation: "" }], onFailed);
    await flush();
    expect(send).not.toHaveBeenCalled();
    expect(onFailed).toHaveBeenCalledOnce();
  });

  it("asks again on the next page for what this one did not hear the end of", async () => {
    stored.set("polyglot.unsettled-saves.7", JSON.stringify(words(1)));
    saves.resume(8);
    expect(send).not.toHaveBeenCalled();
    send.mockRejectedValueOnce(new ApiError(429, { code: "limit" }));
    saves.resume(7);
    expect(stored.size).toBe(1);
    await flush();
    expect(toasts.get().message).toContain("w0");
    expect(stored.size).toBe(0);
  });

  it("sends everything at once when the page is hidden", async () => {
    send.mockReturnValue(new Promise(() => undefined));
    saves.save(words(6), vi.fn());
    hide();
    expect(send).toHaveBeenCalledTimes(6);
  });
});
