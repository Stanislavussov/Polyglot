/**
 * Spec: a word the learner was told is saved gets there, or they are told that it did not.
 * - A lost connection keeps the word and tries again; so does a signed-out browser, without counting.
 * - A refusal that will not change (no translations left) leaves the queue and is reported.
 * - Pressing Save twice, or two triggers at once, sends a word once.
 */
import { describe, expect, it, vi } from "vitest";
import type { Failure, Result } from "./messages.js";
import { createSaveQueue, MAX_ATTEMPTS, type QueueStore } from "./save-queue.js";

const ok: Result<unknown> = { ok: true, value: {} };
const failed = (error: Failure): Result<unknown> => ({ ok: false, error });
const word = { text: "Garten", sourceLang: "de" };

function setup() {
  let saved = JSON.stringify({ queue: [], unsaved: [] });
  const store: QueueStore = {
    read: async () => JSON.parse(saved),
    write: async (state) => {
      saved = JSON.stringify(state);
    },
  };
  const send = vi.fn<(word: { text: string }) => Promise<Result<unknown>>>().mockResolvedValue(ok);
  return { queue: createSaveQueue(store, send), send };
}

describe("save queue", () => {
  it("sends every waiting word once and empties", async () => {
    const { queue, send } = setup();
    await Promise.all([queue.add(word), queue.add(word), queue.add({ text: "les", sourceLang: "cs" })]);
    await Promise.all([queue.flush(), queue.flush()]);
    expect(send.mock.calls.map(([sent]) => sent.text)).toEqual(["Garten", "les"]);
    expect(await queue.isEmpty()).toBe(true);
  });

  it("keeps the word through a lost connection", async () => {
    const { queue, send } = setup();
    send.mockResolvedValueOnce(failed("errGeneral"));
    await queue.add(word);
    await queue.flush();
    expect(await queue.holds(word)).toBe(true);
    await queue.flush();
    expect(await queue.isEmpty()).toBe(true);
    expect(await queue.unsaved()).toEqual([]);
  });

  it("reports a word that never gets through", async () => {
    const { queue, send } = setup();
    send.mockResolvedValue(failed("errGeneral"));
    await queue.add(word);
    for (let i = 0; i < MAX_ATTEMPTS; i++) await queue.flush();
    expect(await queue.unsaved()).toEqual([{ ...word, error: "errGeneral" }]);
    expect(await queue.isEmpty()).toBe(true);
  });

  it("reports a refusal at once and goes on with the next word", async () => {
    const { queue, send } = setup();
    send.mockResolvedValueOnce(failed("errSaveLimit"));
    await queue.add(word);
    await queue.add({ text: "les", sourceLang: "cs" });
    await queue.flush();
    expect(send).toHaveBeenCalledTimes(2);
    expect(await queue.unsaved()).toEqual([{ ...word, error: "errSaveLimit" }]);
  });

  it("waits for the account to be connected again", async () => {
    const { queue, send } = setup();
    send.mockResolvedValue(failed("disconnected"));
    await queue.add(word);
    for (let i = 0; i <= MAX_ATTEMPTS; i++) await queue.flush();
    expect(await queue.holds(word)).toBe(true);
  });

  it("forgets the old refusal when the word is saved again", async () => {
    const { queue, send } = setup();
    send.mockResolvedValueOnce(failed("errSaveLimit"));
    await queue.add(word);
    await queue.flush();
    await queue.add(word);
    expect(await queue.unsaved()).toEqual([]);
  });
});
