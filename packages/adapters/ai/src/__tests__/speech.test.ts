import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../client.js", () => ({ getApiKey: () => "key" }));
vi.mock("../logger.js", () => ({ logRequest: vi.fn() }));
vi.mock("../timeout.js", () => ({
  resolveRequestTimeoutMs: async () => 1000,
  createRequestTimeout: () => ({ signal: undefined, timedOut: () => false, clear: () => undefined }),
}));

const { generateSpeech } = await import("../speech.js");

const fetchMock = vi.fn();
const realFetch = globalThis.fetch;
const asked = () => JSON.parse(String(fetchMock.mock.calls[0]![1].body)).response_format;

/** A second of a 440 Hz tone as Gemini would send it. */
function tone(): Uint8Array<ArrayBuffer> {
  const samples = Int16Array.from({ length: 24_000 }, (_, i) => Math.sin((i * 2 * Math.PI * 440) / 24_000) * 12_000);
  return new Uint8Array(samples.buffer);
}

// The mp3 encoder loads itself through fetch, from a data: address.
beforeEach(() =>
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
    String(url).startsWith("data:") ? realFetch(url, init) : fetchMock(url, init),
  ),
);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("generateSpeech", () => {
  it("passes mp3 through untouched from a model that offers it", async () => {
    fetchMock.mockResolvedValue(new Response(new Uint8Array([0xff, 0xf3, 1, 2])));

    const { bytes } = await generateSpeech({ text: "Haus", modelId: "x-ai/grok-voice-tts-1.0", voice: "eve" });

    expect(asked()).toBe("mp3");
    expect([...bytes]).toEqual([0xff, 0xf3, 1, 2]);
  });

  it("asks Gemini for raw sound and answers with mp3, which Telegram can play", async () => {
    fetchMock.mockResolvedValue(new Response(tone()));

    const { bytes } = await generateSpeech({
      text: "Haus",
      modelId: "google/gemini-3.8-flash-lite-tts",
      voice: "Aoede",
    });

    expect(asked()).toBe("pcm");
    // An mp3 frame starts with eleven set bits.
    expect(bytes[0]).toBe(0xff);
    expect(bytes[1]! & 0xe0).toBe(0xe0);
    // A second at 64 kbit/s is about 8000 bytes: the whole sound is there, not a part of it.
    expect(bytes.length).toBeGreaterThan(7500);
    expect(bytes.length).toBeLessThan(9500);
  });
});
