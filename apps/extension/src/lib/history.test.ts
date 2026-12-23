/**
 * Spec: the newest lookup comes first; the same word on the same page is one entry, on another page
 * another; a word asked again from our own window keeps its page; a lookup that failed for a passing
 * reason is kept without a translation, one that was never a word is not; only websites are linked, and
 * the link points at the sentence; the list is bounded and can be emptied entry by entry or at once.
 */
import { describe, expect, it } from "vitest";
import { createHistory, forAccount, linkTo, MAX_VISITS, type Visit, visitOf } from "./history.js";

function history() {
  let kept: Visit[] = [];
  return createHistory(
    {
      read: async () => kept,
      write: async (visits) => {
        kept = visits;
      },
    },
    () => 1000,
  );
}
const page = (n: number) => `https://example.com/${n}`;

describe("createHistory", () => {
  it("keeps one entry per word and page, newest first, even when added at once", async () => {
    const visits = history();
    await Promise.all([
      visits.add({ text: "pod", url: page(1) }),
      visits.add({ text: "node", url: page(1) }),
      visits.add({ text: "pod", url: page(2) }),
      visits.add({ text: "pod", url: page(1), translation: "под" }),
    ]);
    const list = await visits.list();
    expect(list.map(({ text, url, translation }) => [text, url, translation])).toEqual([
      ["pod", page(1), "под"],
      ["pod", page(2), undefined],
      ["node", page(1), undefined],
    ]);
    expect(new Set(list.map(({ at }) => at)).size).toBe(3);
  });

  it("does not lose the page when the word is asked again without one", async () => {
    const visits = history();
    await visits.add({ text: "pod", url: page(1), title: "Pods" });
    await visits.add({ text: "pod", translation: "под" });
    expect(await visits.list()).toMatchObject([{ text: "pod", url: page(1), title: "Pods", translation: "под" }]);
  });

  it("is bounded, and forgets one entry or all", async () => {
    const visits = history();
    for (let n = 0; n <= MAX_VISITS; n++) await visits.add({ text: `word${n}` });
    const [newest, second] = await visits.list();
    expect(await visits.list()).toHaveLength(MAX_VISITS);
    await visits.remove(newest?.at ?? 0);
    expect((await visits.list())[0]).toEqual(second);
    await visits.clear();
    expect(await visits.list()).toEqual([]);
  });
});

describe("visitOf", () => {
  const found = { ok: true as const, value: { translations: [{ text: "под" }, { text: "Pod" }] } };
  const tab = { url: page(1), title: "Pods" };

  it("keeps the word, its sentence, the answer and the page", () => {
    expect(visitOf({ text: "pod", pageLang: "en", context: "A pod." }, found, tab)).toEqual({
      text: "pod",
      pageLang: "en",
      context: "A pod.",
      translation: "под, Pod",
      url: page(1),
      title: "Pods",
    });
  });

  it.each(["errGeneral", "errLimit", "errUnknown"] as const)("keeps the word after %s", (error) => {
    expect(visitOf({ text: "pod" }, { ok: false, error }, tab)).toEqual({ text: "pod", url: page(1), title: "Pods" });
  });

  it.each(["errSentence", "errEmpty", "disconnected"] as const)("keeps nothing after %s", (error) => {
    expect(visitOf({ text: "pod" }, { ok: false, error }, tab)).toBeNull();
  });

  it.each(["chrome-extension://abc/popup.html", "file:///home/me/book.html"])("does not link %s", (url) => {
    expect(visitOf({ text: "pod" }, found, { url, title: undefined })).toEqual({
      text: "pod",
      translation: "под, Pod",
    });
  });
});

describe("linkTo", () => {
  it.each([
    [page(1), "https://example.com/1#:~:text=A%20well%2Dknown%20pod%2C%20here."],
    [`${page(1)}#part`, "https://example.com/1#part:~:text=A%20well%2Dknown%20pod%2C%20here."],
    [`${page(1)}#:~:text=old`, "https://example.com/1#:~:text=A%20well%2Dknown%20pod%2C%20here."],
  ])("points at the sentence on %s", (url, expected) => {
    expect(linkTo({ at: 1, text: "pod", context: "A well-known pod, here.", url })).toBe(expected);
  });

  it("has nowhere to point without a page", () => {
    expect(linkTo({ at: 1, text: "pod" })).toBeUndefined();
  });
});

describe("what the account keeps", () => {
  it("is the word with its page, without the parts of an address that can hold a key or a password", () => {
    expect(
      forAccount({
        at: 1,
        text: "pod",
        context: "Every pod.",
        url: "https://me:pw@a.test/x?v=1#access_token=s",
        title: "Docs",
      }),
    ).toEqual({ text: "pod", translation: null, context: "Every pod.", url: "https://a.test/x?v=1", title: "Docs" });
  });

  it("goes without an address too long to be sent whole", () => {
    expect(forAccount({ at: 1, text: "pod", url: `https://a.test/${"x".repeat(2_000)}` }).url).toBeNull();
  });
});
