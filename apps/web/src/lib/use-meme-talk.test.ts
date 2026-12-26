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
 */
import { MEMES } from "@polyglot/core/memes";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./api";

const server = vi.hoisted(() => ({ describeMeme: vi.fn() }));
vi.mock("./learn-api", () => ({ learnApi: server }));
vi.mock("./practice-log", () => ({ practiceStep: vi.fn() }));

const { useMemeTalk } = await import("./use-meme-talk");
const { settings } = await import("./settings-store");
const { loadSeenMemes } = await import("./memes");

const review = (...words: string[]) => ({
  status: "described",
  comment: "Хорошо",
  fixes: [],
  natural: "A cat is begging.",
  words: words.map((text) => ({ text, meaning: "…" })),
});

async function visit() {
  const talk = useMemeTalk();
  await talk.deal();
  return talk;
}

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  });
  server.describeMeme.mockReset().mockResolvedValue(review("beg"));
});

describe("a round of memes to describe", () => {
  it("answers each once and gathers the words for the end", async () => {
    const talk = await visit();
    const [first, second, third] = talk.round.value.map(({ id }) => id);
    talk.text.value = " A cat want food ";
    await talk.tell();
    expect(server.describeMeme).toHaveBeenCalledWith(first, "A cat want food");
    expect([talk.told.value, talk.text.value, talk.review.value?.natural]).toEqual([
      "A cat want food",
      "",
      "A cat is begging.",
    ]);
    talk.text.value = "again";
    await talk.tell();
    expect(server.describeMeme).toHaveBeenCalledTimes(1);

    talk.next();
    expect([talk.meme.value?.id, talk.review.value, talk.text.value]).toEqual([second, null, ""]);
    talk.explain();
    talk.next();
    server.describeMeme.mockResolvedValue(review("beg", "fed up"));
    talk.text.value = "A dog";
    await talk.tell();
    talk.next();
    expect(talk.meme.value).toBeUndefined();
    expect(talk.words.value.map(({ text }) => text)).toEqual(["beg", "fed up"]);
    expect(loadSeenMemes()).toEqual([first, second, third]);
    expect(MEMES.length).toBeGreaterThan(3);
  });

  it("tells what a meme means without a word typed", async () => {
    settings.value = { interfaceLang: "ru" } as typeof settings.value;
    const talk = await visit();
    server.describeMeme.mockRejectedValueOnce(new ApiError(429, { code: "limit" }));
    talk.text.value = "A cat";
    await talk.tell();
    server.describeMeme.mockClear();

    talk.explain();
    expect(talk.meaning.value?.joke).toMatch(/[а-я]/);
    expect(server.describeMeme).not.toHaveBeenCalled();
    expect(loadSeenMemes()).toEqual([talk.meme.value?.id]);
    talk.next();
    expect([talk.index.value, talk.meaning.value, talk.review.value]).toEqual([1, null, null]);
    settings.value = null;
  });

  it("does not tell the meaning over a review, or while one is on its way", async () => {
    const talk = await visit();
    talk.text.value = "A cat";
    const sent = talk.tell();
    talk.explain();
    expect(talk.meaning.value).toBeNull();
    await sent;
    talk.explain();
    expect(talk.meaning.value).toBeNull();
  });

  it("leaves in the box what was not judged", async () => {
    const talk = await visit();
    talk.text.value = "Кот";
    server.describeMeme.mockResolvedValueOnce({ status: "other_language" });
    await talk.tell();
    expect([talk.answer.value?.status, talk.review.value, talk.text.value]).toEqual(["other_language", null, "Кот"]);

    server.describeMeme.mockRejectedValueOnce(new Error("offline"));
    await talk.tell();
    expect([talk.failed.value, talk.text.value]).toEqual([true, "Кот"]);

    server.describeMeme.mockRejectedValueOnce(new ApiError(429, { code: "limit", resetAt: "2026-12-27" }));
    await talk.tell();
    expect([talk.failed.value, talk.limit.value]).toEqual([false, { resetAt: "2026-12-27" }]);
  });

  it("drops an answer about a meme already left", async () => {
    const talk = await visit();
    let arrive: (answer: unknown) => void = () => undefined;
    server.describeMeme.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    talk.text.value = "A cat";
    const late = talk.tell();
    talk.next();
    arrive(review("beg"));
    await late;
    expect([talk.review.value, talk.busy.value, talk.words.value]).toEqual([null, false, []]);
  });
});
