/**
 * Spec — the encyclopedia behind "What is it".
 * 1. An article the reader's own edition has too is told from there, linked there.
 * 2. One only the other edition has gives its link and no summary.
 * 3. No article, a list of meanings, an error, a slow answer: null, never a throw.
 * 4. The summary is whole sentences, short enough for a small card.
 * 5. Only a language code can become part of the address.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { shorten, wikipedia } from "../wikipedia.js";

const answers = (...pages: object[]) => {
  const fetchMock = vi.fn();
  for (const page of pages) fetchMock.mockResolvedValueOnce(Response.json({ query: { pages: [page] } }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};
afterEach(() => vi.unstubAllGlobals());

const english = {
  title: "Kubernetes",
  extract: "Kubernetes is a system.",
  canonicalurl: "https://en.wikipedia.org/wiki/Kubernetes",
};

describe("wikipedia.find", () => {
  it("tells an article from the reader's own edition", async () => {
    const fetchMock = answers(
      { ...english, langlinks: [{ title: "Kubernetes" }] },
      {
        title: "Kubernetes",
        extract: "Kubernetes — система.",
        canonicalurl: "https://ru.wikipedia.org/wiki/Kubernetes",
      },
    );
    expect(await wikipedia.find("k8s", "en", "ru")).toEqual({
      title: "Kubernetes",
      summary: "Kubernetes — система.",
      url: "https://ru.wikipedia.org/wiki/Kubernetes",
    });
    expect(fetchMock.mock.calls.map(([url]) => new URL(url as string).host)).toEqual([
      "en.wikipedia.org",
      "ru.wikipedia.org",
    ]);
  });

  it("gives only the link when the reader's edition has no such article", async () => {
    answers(english);
    expect(await wikipedia.find("Kubernetes", "en", "kk")).toMatchObject({ summary: null, url: english.canonicalurl });
  });

  it("asks once when the reader reads that edition", async () => {
    const fetchMock = answers(english);
    expect(await wikipedia.find("Kubernetes", "en", "en")).toMatchObject({ summary: english.extract });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a missing page", { title: "x", missing: true }],
    ["a list of meanings", { title: "Pod", extract: "Pod may refer to:", pageprops: { disambiguation: "" } }],
  ])("answers null for %s", async (_name, page) => {
    answers(page);
    expect(await wikipedia.find("x", "en", "ru")).toBeNull();
  });

  it("answers null when Wikipedia fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new Error("down")));
    expect(await wikipedia.find("x", "en", "ru")).toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response("", { status: 429 })));
    expect(await wikipedia.find("x", "en", "ru")).toBeNull();
  });

  it("never puts anything but a language into the address", async () => {
    const fetchMock = answers(english);
    expect(await wikipedia.find("x", "evil.example/", "ru")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("shorten", () => {
  it("keeps whole sentences within the limit", () => {
    const sentence = `Word ${"word ".repeat(29).trim()}.`;
    expect(shorten([sentence, sentence, sentence].join(" "), "en")).toBe(`${sentence} ${sentence}`);
  });
  it("cuts one endless sentence at a word", () => {
    const short = shorten("word ".repeat(200), "en") ?? "";
    expect(short.length).toBeLessThanOrEqual(351);
    expect(short.endsWith("word…")).toBe(true);
  });
  it("closes the hole a pronunciation leaves", () => {
    expect(shorten("Praha ( ) is ( ; Czech) a city.", "en")).toBe("Praha is (Czech) a city.");
  });
  it("is null for an empty article", () => expect(shorten(" ", "en")).toBeNull());
});
