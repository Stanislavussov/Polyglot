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
const metadataMock = vi.fn();
const asked = () => JSON.parse(String(fetchMock.mock.calls[0]![1].body)).response_format;
const offers = (...values: string[]) =>
  metadataMock.mockImplementation(async () =>
    Response.json({ output_modalities: [{ type: "speech", supported_parameters: { response_format: { values } } }] }),
  );

/** A second of a 440 Hz tone as Gemini would send it. */
function tone(): Uint8Array<ArrayBuffer> {
  const samples = Int16Array.from({ length: 24_000 }, (_, i) => Math.sin((i * 2 * Math.PI * 440) / 24_000) * 12_000);
  return new Uint8Array(samples.buffer);
}

beforeEach(() =>
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    // The mp3 encoder loads itself through fetch, from a data: address.
    if (String(url).startsWith("data:")) return realFetch(url, init);
    return String(url).includes("/speech/models/") ? metadataMock(url) : fetchMock(url, init);
  }),
);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("generateSpeech", () => {
  it("passes mp3 through untouched from a model that offers it", async () => {
    offers("mp3", "pcm");
    fetchMock.mockResolvedValue(new Response(new Uint8Array([0xff, 0xf3, 1, 2])));

    const { bytes } = await generateSpeech({ text: "Haus", modelId: "maker/with-mp3", voice: "eve" });

    expect(asked()).toBe("mp3");
    expect([...bytes]).toEqual([0xff, 0xf3, 1, 2]);
  });

  it("asks a model without mp3 for raw sound and answers with mp3, which Telegram can play", async () => {
    offers("pcm", "wav");
    fetchMock.mockImplementation(async () => new Response(tone()));
    const speech = { text: "Haus", modelId: "maker/raw", voice: "Aoede" };

    const { bytes } = await generateSpeech(speech);

    expect(metadataMock.mock.calls[0]![0]).toContain("/audio/speech/models/maker/raw");
    expect(asked()).toBe("pcm");
    // An mp3 frame starts with eleven set bits.
    expect(bytes[0]).toBe(0xff);
    expect(bytes[1]! & 0xe0).toBe(0xe0);
    // A second at 64 kbit/s is about 8000 bytes: the whole sound is there, not a part of it.
    expect(bytes.length).toBeGreaterThan(7500);
    expect(bytes.length).toBeLessThan(9500);

    await generateSpeech(speech);
    expect(metadataMock).toHaveBeenCalledTimes(1);
  });

  it("encodes at the rate the answer names, so the voice is neither slow nor fast", async () => {
    offers("pcm");
    const type = { "content-type": "audio/pcm;rate=48000;channels=1" };
    fetchMock.mockImplementation(async () => new Response(tone(), { headers: type }));

    const { bytes } = await generateSpeech({ text: "Haus", modelId: "maker/fast-rate", voice: "nadine" });

    // The same samples at twice the rate last half a second.
    expect(bytes.length).toBeLessThan(5500);
  });

  it("still speaks when the metadata cannot be read, and reads it again next time", async () => {
    metadataMock.mockRejectedValue(new Error("offline"));
    fetchMock.mockImplementation(async () => new Response(new Uint8Array([0xff, 0xf3])));
    const speech = { text: "Haus", modelId: "maker/unknown", voice: "" };

    await generateSpeech(speech);
    await generateSpeech(speech);

    expect(asked()).toBe("mp3");
    expect(metadataMock).toHaveBeenCalledTimes(2);
  });
});
