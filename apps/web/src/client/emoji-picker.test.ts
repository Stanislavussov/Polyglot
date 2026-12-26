import { expect, it } from "vitest";
import { STUDY_GROUP } from "../lib/emoji-set";
import { createEmojiPicker } from "./emoji-picker";

const words: Record<string, Record<string, string>> = { ru: { "🐶": "морда собаки|щенок" }, en: { "🐶": "dog face" } };
const language = { code: () => "ru", t: (key: string) => key };
const texts = {
  async emojiWords(code: string) {
    if (!words[code]) throw new Error("offline");
    return words[code];
  },
};
const found = (picker: ReturnType<typeof createEmojiPicker>) => picker.found().flatMap((group) => group.emoji);

it("opens on the study picks only where a list of words is named", () => {
  expect(createEmojiPicker({ texts, language }, { study: true }).groups[0]).toBe(STUDY_GROUP);
  expect(createEmojiPicker({ texts, language }).groups).not.toContain(STUDY_GROUP);
});

it("finds by the learner's language and by English, and shows all again once nothing is asked", async () => {
  const picker = createEmojiPicker({ texts, language });
  await picker.load();
  const all = found(picker).length;
  for (const query of ["щенок", "dog"]) {
    picker.search(query);
    expect(found(picker), query).toEqual(["🐶"]);
  }
  expect(picker.nameOf("🐶")).toBe("морда собаки");
  picker.search(" ");
  expect(found(picker)).toHaveLength(all);
});

it("still finds by English when the learner's own words did not come", async () => {
  const picker = createEmojiPicker({ texts, language: { ...language, code: () => "kk" } });
  await picker.load();
  picker.search("dog");
  expect(picker.get().ready).toBe(true);
  expect(found(picker)).toEqual(["🐶"]);
});
