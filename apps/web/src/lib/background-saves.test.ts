/**
 * Spec — words saved behind the learner's back, after the screen has already said "saved".
 *
 * 1. At most three requests run at once; the rest follow by themselves. Nothing is said while all goes well.
 * 2. A word the server refuses is given back, and one message names every such word.
 * 3. A reached limit stops the rest without asking for each.
 * 4. A cut connection is tried once more.
 * 5. When the page is hidden, everything that still waits is sent at once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  const listeners: (() => void)[] = [];
  vi.stubGlobal("document", {
    visibilityState: "visible",
    // Vue asks for one element as it loads.
    createElement: () => ({}),
    addEventListener: (_type: string, run: () => void) => listeners.push(run),
    hide() {
      this.visibilityState = "hidden";
      for (const run of listeners) run();
      this.visibilityState = "visible";
    },
  });
});

vi.mock("./i18n", () => ({
  lang: { value: "en" },
  t: (key: string, params?: Record<string, unknown>) => `${key} ${JSON.stringify(params ?? {})}`,
}));

import { ApiError, api } from "./api";
import { saveInBackground } from "./background-saves";
import { toastMessage } from "./toast";

const send = vi.spyOn(api, "photoSave");
const words = (count: number) => Array.from({ length: count }, (_, i) => ({ text: `w${i}`, sourceLang: "en" }));
const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  send.mockReset().mockResolvedValue({ entryId: 1 });
  toastMessage.value = null;
});
afterEach(() => vi.useRealTimers());

describe("saveInBackground", () => {
  it("sends three at a time until all are saved, and stays quiet", async () => {
    const answers: (() => void)[] = [];
    send.mockImplementation(() => new Promise((resolve) => answers.push(() => resolve({ entryId: 1 }))));
    const onFailed = vi.fn();
    saveInBackground(words(5), onFailed);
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
    expect(toastMessage.value).toBeNull();
  });

  it("gives a refused word back and names it", async () => {
    send.mockRejectedValueOnce(new ApiError(422, { code: "cannot_save" }));
    const onFailed = vi.fn();
    const list = words(2);
    saveInBackground(list, onFailed);
    await flush();
    expect(onFailed.mock.calls.map(([word]) => word)).toEqual([list[0]]);
    expect(toastMessage.value).toContain("w0");
    expect(toastMessage.value).not.toContain("w1");
  });

  it("stops at the limit", async () => {
    send.mockRejectedValue(new ApiError(429, { code: "limit", resetAt: "2027-01-01T00:00:00Z" }));
    const onFailed = vi.fn();
    saveInBackground(words(8), onFailed);
    await flush();
    expect(send).toHaveBeenCalledTimes(3);
    expect(onFailed).toHaveBeenCalledTimes(8);
  });

  it("tries a cut connection once more", async () => {
    send.mockRejectedValueOnce(new TypeError("Load failed"));
    const onFailed = vi.fn();
    saveInBackground(words(1), onFailed);
    await vi.advanceTimersByTimeAsync(5000);
    expect(send).toHaveBeenCalledTimes(2);
    expect(onFailed).not.toHaveBeenCalled();
  });

  it("sends everything at once when the page is hidden", () => {
    send.mockReturnValue(new Promise(() => {}));
    saveInBackground(words(6), vi.fn());
    (document as unknown as { hide: () => void }).hide();
    expect(send).toHaveBeenCalledTimes(6);
  });
});
