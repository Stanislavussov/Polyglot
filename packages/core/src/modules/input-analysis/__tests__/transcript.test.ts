import { describe, expect, it } from "vitest";
import { tidyTranscript } from "../transcript.js";

describe("tidyTranscript", () => {
  it("drops the full stop after a single word", () => {
    expect(tidyTranscript("Apple.")).toBe("Apple");
    expect(tidyTranscript("  Яблоко. ")).toBe("Яблоко");
  });

  it("drops it after a short phrase, ellipsis included", () => {
    expect(tidyTranscript("good morning.")).toBe("good morning");
    expect(tidyTranscript("на всякий случай…")).toBe("на всякий случай");
  });

  it("keeps a question or exclamation mark on a short phrase", () => {
    expect(tidyTranscript("how are you?")).toBe("how are you?");
    expect(tidyTranscript("Wow!")).toBe("Wow!");
  });

  it("leaves a sentence's punctuation alone", () => {
    const sentence = "I would like to order a coffee with milk, please.";
    expect(tidyTranscript(sentence)).toBe(sentence);
  });

  it("drops a full stop that a pause put in the middle of a sentence", () => {
    expect(tidyTranscript("It is clear for all people in the room. is evident.")).toBe(
      "It is clear for all people in the room is evident.",
    );
    expect(tidyTranscript("Это когда всем понятно... без доказательств и споров.")).toBe(
      "Это когда всем понятно без доказательств и споров.",
    );
  });

  it("keeps the stop between two sentences and after a short form", () => {
    for (const text of [
      "I live in a big house. My brother lives there too.",
      "We need apples, pears, etc. and then we can go home.",
      "Встреча будет в пятницу, т. е. через два дня после праздника.",
    ]) {
      expect(tidyTranscript(text)).toBe(text);
    }
  });

  it("returns a lone dot as it was rather than an empty text", () => {
    expect(tidyTranscript(".")).toBe(".");
  });
});
