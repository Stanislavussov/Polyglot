import catalogue from "../emoji/emoji-catalogue.json";

export interface EmojiGroup {
  key: string;
  emoji: string[];
}

/** By emoji: its name, then the other words that find it, split by "|". */
export type EmojiWords = Record<string, string>;

/** Every emoji there is, by Unicode's own groups and order (scripts/build-emoji.ts). Skin tones are not listed apart. */
export const EMOJI_GROUPS: EmojiGroup[] = Object.entries(catalogue).map(([key, emoji]) => ({
  key,
  emoji: emoji.split(" "),
}));

/** The picker with the padding of its popover, in px. */
export const EMOJI_POPOVER_HEIGHT = 472;

/** What fits a list of words, ahead of the whole catalogue when a dictionary is named. */
export const STUDY_GROUP: EmojiGroup = {
  key: "study",
  emoji:
    "📚 📖 📝 ✏️ 🖊️ 🖍️ 📓 📒 📕 📗 📘 📙 🎓 🏫 🧠 💡 🔤 🔠 🔡 🔢 🗣️ 💬 💭 🗨️ 🎯 ⭐ 🌟 🔥 ✅ ❓ ❗ 📌 🔖 🏷️ 🗂️ 📎 🔍 🧾 📅 ⏰".split(
      " ",
    ),
};

export const emojiName = (emoji: string, words: readonly EmojiWords[]): string =>
  words[0]?.[emoji]?.split("|")[0] ?? emoji;

/** Accents and case never decide a match: "ёлка" is typed "елка", "káva" is typed "kava". */
const plain = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The emoji whose words begin with every word of the query; a group named by the query comes whole. */
export function searchEmoji(
  groups: readonly EmojiGroup[],
  words: readonly EmojiWords[],
  query: string,
  label: (key: string) => string,
): EmojiGroup[] {
  const asked = plain(query).split(/\s+/).filter(Boolean);
  const matches = (text: string): boolean => {
    const own = plain(text).split(/[^\p{L}\p{N}]+/u);
    return asked.every((part) => own.some((word) => word.startsWith(part)));
  };
  return groups
    .map((group) => {
      if (asked.join("").length > 2 && matches(label(group.key))) return group;
      // The study picks stand in their own groups as well: found once is enough.
      if (group.key === STUDY_GROUP.key) return { ...group, emoji: [] };
      return {
        ...group,
        emoji: group.emoji.filter((one) => one === query.trim() || words.some((list) => matches(list[one] ?? ""))),
      };
    })
    .filter((group) => group.emoji.length > 0);
}
