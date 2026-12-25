import { type SharedWord, type SupportedLang, t } from "@polyglot/core";
import { esc } from "./card-sections.js";

const MAX_WORDS = 5;
/** A preview: a friend can send a whole sentence, and the rest of it is behind the button. */
const MAX_LENGTH = 40;

const shorten = (text: string): string => {
  const letters = [...text];
  return letters.length > MAX_LENGTH ? `${letters.slice(0, MAX_LENGTH).join("").trimEnd()}…` : text;
};

/** Who sent the words, then the words themselves. */
export function renderFriendWords(
  nickname: string,
  words: readonly Pick<SharedWord, "original" | "emoji">[],
  lang: SupportedLang,
): string {
  const title = t(words.length === 1 ? "friendWordTold" : "friendWordsTold", lang, { name: nickname });
  const lines = words
    .slice(0, MAX_WORDS)
    .map(({ original, emoji }) => `${emoji ? `${esc(emoji)} ` : ""}<b>${esc(shorten(original))}</b>`);
  return [esc(title), "", ...lines, ...(words.length > MAX_WORDS ? ["…"] : [])].join("\n");
}
