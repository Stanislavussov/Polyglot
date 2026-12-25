import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import en from "../emoji/emoji-words.en.json";
import ru from "../emoji/emoji-words.ru.json";
import { EMOJI_GROUPS, emojiName, loadEmojiWords, STUDY_GROUP, searchEmoji } from "./emoji-set";

const all = EMOJI_GROUPS.flatMap((group) => group.emoji);
const label = (key: string) => ({ flags: "Флаги", study: "Учёба" })[key] ?? key;
const find = (query: string) =>
  searchEmoji([STUDY_GROUP, ...EMOJI_GROUPS], [ru, en], query, label).flatMap((group) => group.emoji);

describe("the emoji catalogue", () => {
  it("offers every emoji once, not a hand-picked few", () => {
    expect(all.length).toBeGreaterThan(1800);
    expect(new Set(all).size).toBe(all.length);
  });

  it("has every study pick in the catalogue too, so search finds it", () => {
    expect(STUDY_GROUP.emoji.filter((emoji) => !all.includes(emoji))).toEqual([]);
  });

  it("fits every emoji into what the server takes as a dictionary's icon", () => {
    expect(all.filter((emoji) => emoji.length > 16)).toEqual([]);
  });

  it("names every emoji in every interface language", async () => {
    const locales = readdirSync("packages/core/src/modules/i18n/locales").map((file) => file.replace(".json", ""));
    for (const lang of locales) {
      const [words] = await loadEmojiWords(lang);
      expect(Object.keys(words ?? {}), lang).toEqual(all);
    }
  });
});

describe("emoji search", () => {
  it("finds by the learner's language and by English", () => {
    expect(find("собака")).toContain("🐶");
    expect(find("dog")).toContain("🐶");
  });

  it("finds a flag by its country and by its language", () => {
    expect(find("Германия")).toEqual(["🇩🇪"]);
    expect(find("немецкий")).toContain("🇩🇪");
  });

  it("ignores case, accents and ё", () => {
    expect(find("ЁЛКА")).toEqual(find("елка"));
    expect(find("елка")).toContain("🎄");
  });

  it("narrows with every word typed", () => {
    expect(find("red heart")).toContain("❤️");
    expect(find("red heart")).not.toContain("💙");
  });

  it("gives a whole group by its name", () => {
    expect(find("учеба")).toEqual(expect.arrayContaining(STUDY_GROUP.emoji));
    expect(find("флаги").length).toBeGreaterThan(250);
  });

  it("finds an emoji pasted into the field, and nothing for nonsense", () => {
    expect(find("🦊")).toEqual(["🦊"]);
    expect(find("щщщщ")).toEqual([]);
  });
});

it("names an emoji in the learner's language, and by itself until the names are here", () => {
  expect(emojiName("🐶", [ru, en])).toBe("морда собаки");
  expect(emojiName("🐶", [])).toBe("🐶");
});
