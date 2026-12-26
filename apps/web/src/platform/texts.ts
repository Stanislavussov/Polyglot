import type { Texts } from "../client/ports";
import type { EmojiWords } from "../lib/emoji-set";

type Messages = Record<string, string>;
// Lazy per-language chunks: a learner downloads only English and their own language.
const loaders = import.meta.glob<Messages>(["../i18n/generated/*.json", "!../i18n/generated/en.json"], {
  import: "default",
});
// English ships in the main bundle so the page still reads as text when settings fail to load.
const bundledEnglish = import.meta.glob<Messages>("../i18n/generated/en.json", { import: "default", eager: true });
// 30-50 KB a language, so only the languages in use are downloaded, and only once the picker is opened.
const emojiWords = import.meta.glob<EmojiWords>("../emoji/emoji-words.*.json", { import: "default" });

export const texts: Texts = {
  english: bundledEnglish["../i18n/generated/en.json"] ?? {},
  async load(code) {
    return (await loaders[`../i18n/generated/${code}.json`]?.()) ?? {};
  },
  speaks(code) {
    document.documentElement.lang = code;
  },
  ofDevice: () => navigator.language,
  allOfDevice: () => navigator.languages,
  emojiWords: async (code) => (await emojiWords[`../emoji/emoji-words.${code}.json`]?.()) ?? null,
};
