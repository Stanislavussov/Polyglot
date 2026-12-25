import { describe, expect, it } from "vitest";
import { HUE_ICON, HUE_SOFT, sectionHue } from "./hues";

describe("section colours", () => {
  it("gives each main section its own colour", () => {
    const hues = (["translate", "dictionary", "review", "learn", "progress"] as const).map(sectionHue);
    expect(new Set(hues).size).toBe(hues.length);
  });

  it("keeps every Learn mode in the Learn colour", () => {
    for (const page of [
      "mentor",
      "grammar",
      "expressions",
      "pick",
      "videos",
      "articles",
      "snake",
      "explain",
      "lock",
    ] as const) {
      expect(sectionHue(page)).toBe(sectionHue("learn"));
    }
  });

  it("keeps the word page opened from the dictionary in the dictionary colour", () => {
    expect(sectionHue("ask")).toBe(sectionHue("dictionary"));
  });

  it("leaves pages outside the sections in the brand colour", () => {
    expect(sectionHue("settings")).toBeNull();
  });

  it("names only tokens defined in tokens.css, as whole class names Tailwind can find", () => {
    for (const map of [HUE_ICON, HUE_SOFT]) {
      for (const classes of Object.values(map)) expect(classes).toMatch(/^(?:[\w:-]+-hue-[\w-]+ ?)+$/);
    }
  });
});
