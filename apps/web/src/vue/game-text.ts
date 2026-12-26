import type { BoardTone } from "../client/snake-board";

export const WORD_TONE: Record<BoardTone, string> = {
  play: "text-primary",
  answer: "text-primary",
  solved: "text-hue-green",
  missed: "text-danger",
};

/** A long order takes smaller type, so it stays within two lines and the stage keeps its height. */
export function clueSize(clue: string): string {
  const letters = Array.from(clue).length;
  if (letters <= 20) return "text-2xl";
  return letters <= 32 ? "text-xl" : "text-base";
}
