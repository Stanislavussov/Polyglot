/**
 * Spec — the search over the whole panel.
 * 1. A feature is found by its name, its description, its modes and its Russian words; a piece of a feature is found too.
 * 2. Every word that was typed has to be found; the order, the case, "ё" and a Russian ending do not matter.
 * 3. A name beats a description. The kind with the best answer goes first.
 * 4. A result leads to the very row, page or setting, and says whether the feature is on and which plan it starts with.
 * 5. Pages and settings are found without the list of features. Nothing typed offers the pages.
 * 6. What was found by a mode names the mode.
 */
import { describe, expect, it } from "vitest";
import type { FeatureListItem, FeatureListResponse } from "./api";
import { featureAnchor, featureEntries, found, search } from "./search";

const item = (name: string, patch: Partial<FeatureListItem> = {}): FeatureListItem => ({
  id: name,
  name,
  about: "",
  keywords: "",
  modes: [],
  group: { id: "free", label: "Free" },
  movable: true,
  on: true,
  switchable: true,
  limits: null,
  plans: {},
  parts: [],
  ...patch,
});
const list: FeatureListResponse = {
  plans: [],
  roles: [],
  sections: [
    {
      category: "Translation and dictionary",
      name: "Translation",
      items: [
        item("Word audio", {
          about: "Hear how a word sounds",
          keywords: "озвучка произношение аудио",
          modes: ["Translation card", "Word snake"],
          group: { id: "pro", label: "Pro" },
        }),
        item("Word snake", { about: "Swipe through the letters", keywords: "змейка слов", on: false }),
        item("Explain it to the monster", {
          about: "Describe a word",
          keywords: "объясни монстру",
          parts: [item("Describe by voice", { about: "Out loud", keywords: "описать голосом" })],
        }),
        item("Kids mode", { about: "From the first words", keywords: "детский режим ребёнок" }),
      ],
    },
  ],
};
const features = featureEntries(list);
const names = (query: string) => found(features, query).map(({ name }) => name);

describe("the search", () => {
  it.each([
    ["word au", ["Word audio"]],
    ["AUDIO word", ["Word audio"]],
    ["sounds", ["Word audio"]],
    ["озвучку", ["Word audio"]],
    ["змейки", ["Word snake"]],
    ["ребенок", ["Kids mode"]],
    ["by voice", ["Describe by voice"]],
    ["describe", ["Describe by voice", "Explain it to the monster"]],
    ["audio monster", []],
  ])("finds %j", (query, expected) => {
    expect(names(query)).toEqual(expected);
  });

  it("puts a name before a mode, and names the mode it was found by", () => {
    const results = found(features, "snake");
    expect(results.map(({ name, by }) => [name, by])).toEqual([
      ["Word snake", null],
      ["Word audio", "Word snake"],
    ]);
  });

  it("leads to the row, and says how the feature stands", () => {
    expect(found(features, "audio")[0]).toMatchObject({
      href: "/feature-list#word-audio",
      badge: "Pro",
      where: "Translation",
    });
    expect(found(features, "snake")[0]).toMatchObject({ badge: "Off" });
    expect(found(features, "by voice")[0]).toMatchObject({ where: "Explain it to the monster" });
    expect(featureAnchor("Face ID, fingerprint or PIN")).toBe("face-id-fingerprint-or-pin");
  });

  it("puts the kind with the best answer first", () => {
    expect(search("audio", features).map(({ name }) => name)).toEqual(["Features", "Settings"]);
    expect(search("temperature", features)[0]).toMatchObject({
      name: "Settings",
      entries: [{ name: "Temperature", href: "/settings#ai-defaults.temperature", where: "AI defaults" }],
    });
    expect(search("промокод", features)[0]).toMatchObject({ name: "Pages", entries: [{ href: "/promo-codes" }] });
  });

  it("works without the list of features, and offers the pages when nothing is typed", () => {
    expect(search("настройки", [])[0]?.entries[0]?.href).toBe("/settings");
    const [pages, ...rest] = search("  ", features);
    expect(pages).toMatchObject({ name: "Pages" });
    expect(pages?.entries[0]?.name).toBe("Overview");
    expect(rest).toEqual([]);
    expect(search("qwertyuiop", features)).toEqual([]);
  });
});
