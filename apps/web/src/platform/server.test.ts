import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../lib/api-error";
import type { TranslateResult } from "../lib/types";
import { api } from "./api";
import { server } from "./server";
import { talkApi } from "./talk-api";

/**
 * Spec — answers that come in pieces:
 * 1. Each line is handed over as it arrives, however the network cuts it; reading stops when the reader has enough.
 * 2. A server that answers in one piece is read as well.
 * 3. A refusal, a line that is not JSON and an answer that never settles are server errors.
 * 4. Sound goes out as sound, everything else as JSON.
 */
const answer = (body: string, type: string, status = 200) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(body, { status, headers: { "content-type": type } })),
  );
const lines = (...all: object[]) => `${all.map((line) => JSON.stringify(line)).join("\n")}\n`;
const card = { original: "Hund" } as TranslateResult;
const NDJSON = "application/x-ndjson";

describe("an answer in pieces", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the card as it settles and gives the settled one", async () => {
    answer(lines({ type: "preview", card: {} }, { type: "done", card }, { type: "preview", card }), NDJSON);
    const onPreview = vi.fn();
    expect(await api.translateProgressive("Hund", {}, onPreview)).toEqual(card);
    expect(onPreview).toHaveBeenCalledTimes(1);
  });

  it("puts together a line the network has cut", async () => {
    const pieces = ['{"a":', "1}\n{", '"a":2}'].map((piece) => new TextEncoder().encode(piece));
    const body = new ReadableStream({
      pull: (stream) => {
        const next = pieces.shift();
        if (next) stream.enqueue(next);
        else stream.close();
      },
    });
    vi.stubGlobal("fetch", async () => new Response(body, { headers: { "content-type": NDJSON } }));
    const heard: unknown[] = [];
    await server.stream("/x", {}, (line) => void heard.push(line));
    expect(heard).toEqual([{ a: 1 }, { a: 2 }]);
  });

  it("reads an answer that came in one piece", async () => {
    answer(JSON.stringify(card), "application/json");
    expect(await api.translateProgressive("Hund", {}, vi.fn())).toEqual(card);
  });

  it.each([
    ["a refusal in the stream", lines({ type: "error", status: 429, body: { code: "limit" } }), 200, 429],
    ["a refusal before it", "{}", 422, 422],
    ["a line that is not JSON", "<html>\n", 200, 500],
    ["a stream that never settles", lines({ type: "preview", card }), 200, 500],
  ])("fails on %s", async (_case, body, status, expected) => {
    answer(body, NDJSON, status);
    vi.stubGlobal("window", { location: { pathname: "/translate/", search: "" } });
    const failure = await api.translateProgressive("Hund", {}, vi.fn()).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiError).status).toBe(expected);
  });

  it("sends what was said as sound, and all it hears back to the call", async () => {
    answer(lines({ type: "a" }, { type: "b" }), NDJSON);
    const heard = vi.fn();
    const wav = new Blob(["RIFF"]);
    await talkApi.turn("7", wav, { merge: true, final: false, over: false }, heard);
    expect(heard).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenCalledWith(
      "/api/conversation/7/turn?merge=1&final=0&over=0",
      expect.objectContaining({ body: wav, headers: expect.objectContaining({ "Content-Type": "audio/wav" }) }),
    );
  });
});
