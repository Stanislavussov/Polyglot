import { type SharedWord, type SupportedLang, t } from "@polyglot/core";
import { esc } from "./card-sections.js";

const MAX_WORDS = 5;
/** A friend can send a whole sentence; the rest of it is behind the button. */
const MAX_LENGTH = 120;

const shorten = (text: string): string => {
  const letters = [...text];
  return letters.length > MAX_LENGTH ? `${letters.slice(0, MAX_LENGTH).join("").trimEnd()}…` : text;
};

type Line = Pick<SharedWord, "original" | "emoji">;

function renderNews(title: string, words: readonly Line[]): string {
  const lines = words
    .slice(0, MAX_WORDS)
    .map(({ original, emoji }) => `${emoji ? `${esc(emoji)} ` : ""}<b>${esc(shorten(original))}</b>`);
  return [esc(title), "", ...lines, ...(words.length > MAX_WORDS ? ["…"] : [])].join("\n");
}

/** Who sent the words, then the words themselves. */
export function renderFriendWords(nickname: string, words: readonly Line[], lang: SupportedLang): string {
  return renderNews(t(words.length === 1 ? "friendWordTold" : "friendWordsTold", lang, { name: nickname }), words);
}

/** Who reacted, then each word behind the reaction it got. */
export function renderFriendReactions(
  nickname: string,
  words: readonly Pick<SharedWord, "original" | "reaction">[],
  lang: SupportedLang,
): string {
  return renderNews(
    t(words.length === 1 ? "friendReactionTold" : "friendReactionsTold", lang, { name: nickname }),
    words.map(({ original, reaction }) => ({ original, emoji: reaction })),
  );
}
