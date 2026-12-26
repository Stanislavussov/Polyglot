import { describe, expect, it } from "vitest";
import { readSpeechFormat } from "../speech-format.js";

const model = (values?: string[]) => ({
  output_modalities: [
    { type: "speech", supported_parameters: values ? { response_format: { type: "enum", values } } : {} },
  ],
});

describe("readSpeechFormat", () => {
  it("takes mp3 wherever it is offered", () => {
    expect(readSpeechFormat(model(["pcm", "wav", "mp3"]))).toBe("mp3");
  });

  it("takes raw sound from a model without mp3", () => {
    expect(readSpeechFormat(model(["pcm", "wav"]))).toBe("pcm");
  });

  it("asks for mp3 when the metadata names no formats", () => {
    expect(readSpeechFormat(model())).toBe("mp3");
  });

  it("refuses a model whose sound we cannot deliver, naming what it offers", () => {
    expect(() => readSpeechFormat(model(["opus"]))).toThrow("only opus");
  });
});
