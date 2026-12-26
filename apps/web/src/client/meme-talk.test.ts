/**
 * Spec — a visit to "English in memes":
 *
 * 1. A meme is described once; its review stays beside the learner's text until they go on.
 * 2. A text in another language, or one that could not be judged, stays in the box to be mended or sent again.
 * 3. The allowance used up is told with the time it comes back.
 * 4. An answer about a meme already left does not land on the next one.
 * 5. The words of every review are kept for the end of the round, each once.
 * 6. Instead of describing a meme the learner may ask what it means: nothing is typed or sent, it is told at once in their
 *    language, also with the day's allowance used up, and the meme counts as seen.
 * 7. What was seen is kept on the device, once each; a broken storage only means starting afresh.
 */
import { MEMES } from "@polyglot/core/memes";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clientOf, keptIn } from "../../test/client-of";
import { ApiError } from "../lib/api-error";
import type { Settings } from "../lib/types";
import { createMemeTalk, loadSeenMemes, markMemeSeen } from "./meme-talk";

const describeMeme = vi.fn();
const memeMeanings = async (lang: string) =>
  lang === "ru" ? Object.fromEntries(MEMES.map(({ id }) => [id, { joke: `шутка ${id}` }])) : {};
const kept = new Map<string, string>();
const storage = keptIn(kept);

const review = (...words: string[]) => ({
  status: "described",
  comment: "Хорошо",
  fixes: [],
  natural: "A cat is begging.",
  words: words.map((text) => ({ text, meaning: "…" })),
});

async function visit() {
  const client = clientOf({
    learnApi: { describeMeme },
    api: { practiceStep: async () => undefined },
    gameBooks: { memes: async () => MEMES, memeMeanings },
    storage,
  });
  client.settings.change({ interfaceLang: "ru", learningLangs: ["en"] } as unknown as Settings);
  const talk = client.open(createMemeTalk);
  await talk.deal();
  return talk;
}

beforeEach(() => {
  kept.clear();
  describeMeme.mockReset().mockResolvedValue(review("beg"));
});

describe("a round of memes to describe", () => {
  it("answers each once and gathers the words for the end", async () => {
    const talk = await visit();
    const [first, second, third] = talk.get().round.map(({ id }) => id);
    talk.write(" A cat want food ");
    await talk.tell();
    expect(describeMeme).toHaveBeenCalledWith(first, "A cat want food");
    expect(talk.get()).toMatchObject({ told: "A cat want food", text: "" });
    expect(talk.review()?.natural).toBe("A cat is begging.");
    talk.write("again");
    await talk.tell();
    expect(describeMeme).toHaveBeenCalledTimes(1);

    talk.next();
    expect([talk.meme()?.id, talk.review(), talk.get().text]).toEqual([second, null, ""]);
    talk.explain();
    talk.next();
    describeMeme.mockResolvedValue(review("beg", "fed up"));
    talk.write("A dog");
    await talk.tell();
    talk.next();
    expect(talk.meme()).toBeUndefined();
    expect(talk.get().words.map(({ text }) => text)).toEqual(["beg", "fed up"]);
    expect(loadSeenMemes(storage)).toEqual([first, second, third]);
  });

  it("tells what a meme means without a word typed", async () => {
    const talk = await visit();
    describeMeme.mockRejectedValueOnce(new ApiError(429, { code: "limit" }));
    talk.write("A cat");
    await talk.tell();
    describeMeme.mockClear();

    talk.explain();
    expect(talk.get().meaning).toEqual({ joke: `шутка ${talk.meme()?.id}` });
    expect(describeMeme).not.toHaveBeenCalled();
    expect(loadSeenMemes(storage)).toEqual([talk.meme()?.id]);
    talk.next();
    expect(talk.get()).toMatchObject({ index: 1, meaning: null });
  });

  it("does not tell the meaning over a review, or while one is on its way", async () => {
    const talk = await visit();
    talk.write("A cat");
    const sent = talk.tell();
    talk.explain();
    expect(talk.get().meaning).toBeNull();
    await sent;
    talk.explain();
    expect(talk.get().meaning).toBeNull();
  });

  it("leaves in the box what was not judged", async () => {
    const talk = await visit();
    talk.write("Кот");
    describeMeme.mockResolvedValueOnce({ status: "other_language" });
    await talk.tell();
    expect(talk.get()).toMatchObject({ answer: { status: "other_language" }, text: "Кот" });
    expect(talk.review()).toBeNull();

    describeMeme.mockRejectedValueOnce(new Error("offline"));
    await talk.tell();
    expect(talk.get()).toMatchObject({ failed: true, text: "Кот" });

    describeMeme.mockRejectedValueOnce(new ApiError(429, { code: "limit", resetAt: "2026-12-27" }));
    await talk.tell();
    expect(talk.get()).toMatchObject({ failed: false, limit: { resetAt: "2026-12-27" } });
  });

  it("drops an answer about a meme already left", async () => {
    const talk = await visit();
    let arrive: (answer: unknown) => void = () => undefined;
    describeMeme.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    talk.write("A cat");
    const late = talk.tell();
    talk.next();
    arrive(review("beg"));
    await late;
    expect(talk.review()).toBeNull();
    expect(talk.get()).toMatchObject({ busy: false, words: [] });
  });
});

describe("the memes seen", () => {
  it("are remembered once each, the latest last", () => {
    for (const id of ["a", "b", "a"]) markMemeSeen(storage, id);
    expect(loadSeenMemes(storage)).toEqual(["b", "a"]);
  });

  it("are none when the storage is broken", () => {
    kept.set("polyglot.memes.seen", "{");
    expect(loadSeenMemes(storage)).toEqual([]);
  });
});
