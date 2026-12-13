import { describe, expect, it } from "vitest";
import { parseCliOptions, parseVoice } from "./cli.js";

const now = new Date("2026-12-08T10:00:00.000Z");

describe("parseCliOptions", () => {
  it("reads voices, transcribers, end-of-turn models, languages and prices", () => {
    const options = parseCliOptions(
      [
        "--tts",
        "elevenlabs/eleven-v4-turbo@Rachel, google/gemini-3.1-flash-tts-preview@Kore",
        "--stt",
        "openai/whisper-large-v3",
        "--stt-prompt",
        "--turn",
        "google/gemini-3.1-flash-lite",
        "--repair",
        "google/gemini-3.1-flash-lite",
        "--langs",
        "ru,uk",
        "--tts-price",
        "elevenlabs/eleven-v4-turbo=40",
        "--output",
        "./out",
      ],
      now,
    );

    expect(options.tts).toEqual([
      { model: "elevenlabs/eleven-v4-turbo", voice: "Rachel" },
      { model: "google/gemini-3.1-flash-tts-preview", voice: "Kore" },
    ]);
    expect(options).toMatchObject({
      stt: ["openai/whisper-large-v3"],
      sttWithPrompt: true,
      turnEnd: ["google/gemini-3.1-flash-lite"],
      repair: ["google/gemini-3.1-flash-lite"],
      langs: ["ru", "uk"],
      prices: { "elevenlabs/eleven-v4-turbo": 40 },
    });
    expect(options.outputDir).toMatch(/\/out$/);
  });

  it("writes to a timestamped, git-ignored folder by default", () => {
    expect(parseCliOptions(["--turn", "m"], now).outputDir).toMatch(/voice-benchmark-out\/2026-12-08T10-00-00Z$/);
  });

  it("refuses to run nothing", () => {
    expect(() => parseCliOptions([], now)).toThrow("Nothing to run");
  });

  it("refuses STT without a voice to read the fixtures", () => {
    expect(() => parseCliOptions(["--stt", "whisper"], now)).toThrow("--speaker");
    expect(parseCliOptions(["--stt", "whisper", "--speaker", "x-ai/grok-voice-tts-1.0@eve"], now).speaker).toEqual({
      model: "x-ai/grok-voice-tts-1.0",
      voice: "eve",
    });
  });

  it("refuses the second look without transcripts to read", () => {
    expect(() => parseCliOptions(["--turn", "m", "--repair", "fixer"], now)).toThrow("--stt");
  });

  it("rejects a malformed price", () => {
    expect(() => parseCliOptions(["--turn", "m", "--tts-price", "eleven"], now)).toThrow("--tts-price");
  });
});

describe("parseVoice", () => {
  it("keeps a model without a voice, and splits on the last @", () => {
    expect(parseVoice("openai/gpt-audio-mini")).toEqual({ model: "openai/gpt-audio-mini", voice: "" });
    expect(parseVoice("vendor/model:beta@voice")).toEqual({ model: "vendor/model:beta", voice: "voice" });
  });
});
