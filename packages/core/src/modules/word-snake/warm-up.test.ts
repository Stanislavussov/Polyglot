import { describe, expect, it } from "vitest";
import type { SnakeItem } from "./items.js";
import { easeIn } from "./warm-up.js";

const item = (answer: string, kind: SnakeItem["kind"] = "word", entryId: number | null = 1) => ({
  answer,
  kind,
  entryId,
});
const answers = (items: ReturnType<typeof item>[]) => easeIn(items).map((i) => i.answer);

describe("easeIn", () => {
  it("opens with the three shortest single words and keeps the dealt order otherwise", () => {
    const dealt = [
      item("give up", "phrasal_verb"),
      item("weather"),
      item("tree"),
      item("bottle"),
      item("key"),
      item("break the ice", "expression"),
    ];
    expect(answers(dealt)).toEqual(["tree", "bottle", "key", "give up", "weather", "break the ice"]);
  });

  it("prefers the learner's own words to shorter ready-made ones", () => {
    const ready = ["cat", "dog", "sun"].map((word) => item(word, "word", null));
    expect(answers([...ready, item("weather")])).toEqual(["cat", "dog", "weather", "sun"]);
  });

  it("takes a noun with its article for one word", () => {
    expect(answers([item("in Kontakt bleiben", "expression"), item("der Baum", "expression")])).toEqual([
      "der Baum",
      "in Kontakt bleiben",
    ]);
  });

  it("leaves a game of phrases alone as it was dealt", () => {
    const phrases = [item("give up", "phrasal_verb"), item("get on", "phrasal_verb")];
    expect(answers(phrases)).toEqual(["give up", "get on"]);
  });
});
