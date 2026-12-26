/**
 * Spec — what the learner did, on its way to the server:
 *
 * 1. Things are sent in order, each once; one that failed stays and goes first next time, with the same body.
 * 2. It outlives the page: another visit sends it.
 * 3. What the server refuses for good is dropped and does not hold up the rest; a lost session or a busy server is not that.
 * 4. A storage that cannot be written loses nothing while the page is open.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../lib/api-error";

const request = vi.hoisted(() => vi.fn());
vi.mock("../platform/server", async (original) => ({
  ...(await original<typeof import("../platform/server")>()),
  request,
}));

let full = false;
const visit = async () => {
  vi.resetModules();
  return import("./outbox");
};
const paths = () => request.mock.calls.map(([, path]) => path);

beforeEach(() => {
  full = false;
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (full) throw new Error("full");
      store.set(key, value);
    },
  });
  request.mockReset().mockResolvedValue(undefined);
});

describe("outbox", () => {
  it("sends in order and keeps what failed for the next visit", async () => {
    request.mockRejectedValue(new Error("offline"));
    const first = await visit();
    first.post("/games/feed/words/1", { result: "fed" });
    first.post("/games/feed/words/2", { result: "missed" });
    await first.flushOutbox();
    expect(first.answersStuck.value).toBe(true);

    request.mockReset().mockResolvedValue(undefined);
    const second = await visit();
    await second.flushOutbox();
    expect(request.mock.calls).toEqual([
      ["POST", "/games/feed/words/1", { result: "fed" }],
      ["POST", "/games/feed/words/2", { result: "missed" }],
    ]);
    await second.flushOutbox();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it.each([
    [404, ["/a", "/b"]],
    [400, ["/a", "/b"]],
    [401, ["/a", "/a", "/b"]],
    [429, ["/a", "/a", "/b"]],
    [500, ["/a", "/a", "/b"]],
  ])("after a %i sends %j", async (status, expected) => {
    // The class of this visit's module graph, or `instanceof` would not know it.
    const box = await visit();
    const { ApiError: Current } = await import("../lib/api-error");
    request.mockRejectedValueOnce(new (Current as typeof ApiError)(status, {}));
    box.post("/a", {});
    await box.flushOutbox();
    box.post("/b", {});
    await box.flushOutbox();
    expect(paths()).toEqual(expected);
  });

  it("does not trouble the learner about a step of the funnel", async () => {
    request.mockRejectedValue(new Error("offline"));
    const box = await visit();
    box.post("/practice/steps", {});
    await box.flushOutbox();
    expect(box.answersStuck.value).toBe(false);
  });

  it("works with a storage that cannot be written", async () => {
    full = true;
    request.mockRejectedValueOnce(new Error("offline"));
    const box = await visit();
    box.post("/a", {});
    await box.flushOutbox();
    await box.flushOutbox();
    expect(paths()).toEqual(["/a", "/a"]);
  });
});
