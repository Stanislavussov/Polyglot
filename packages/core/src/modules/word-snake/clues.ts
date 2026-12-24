import type { SrsDueVocabularyCard } from "../../ports/vocabulary.repository.js";

/** A longer clue is an explanation, not a word to recall, and pushes the game off a phone screen. */
export const MAX_CLUE_LETTERS = 48;

/** A stress mark helps with a word being learned; in the learner's own language it only gets in the way. */
const withoutStress = (text: string): string => text.replace(/(?<=\p{Script=Cyrillic})\u0301/gu, "");

/**
 * Each entry in the learner's own language. A word saved from one studied language into another has a card with no native
 * side, and its other side would bring a second studied language into a game that is played in one.
 */
export function nativeClues(
  cards: readonly SrsDueVocabularyCard[],
  nativeLang: string,
  codeOf: (id: number) => string | undefined,
  maxLetters = Number.POSITIVE_INFINITY,
): Map<number, string> {
  const clues = new Map<number, string>();
  const add = (entryId: number, text: string | null | undefined): void => {
    const clue = withoutStress(text?.trim() ?? "");
    if (clue && Array.from(clue).length <= maxLetters) clues.set(entryId, clue);
  };
  for (const { entryId, nativeMeaning } of cards) add(entryId, nativeMeaning);
  for (const card of cards) {
    if (codeOf(card.targetLangId) === nativeLang) add(card.entryId, card.text);
    if (codeOf(card.sourceLangId) === nativeLang) add(card.entryId, card.original);
  }
  return clues;
}
