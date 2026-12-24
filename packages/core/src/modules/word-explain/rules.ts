import { withoutNotes } from "../word-feed/options.js";
import { LEADS } from "../word-snake/items.js";

/** Below this an ending cannot be told from another word: "hear" is not "heart", nor "party" a "part". */
const MIN_STEM = 7;
const MAX_ENDING = 3;

/** "schovat se" and "schovat" are one word to a learner, and "se" is in every other sentence. */
const REFLEXIVES: ReadonlySet<string> = new Set(["se", "si", "sie", "sich", "s"]);

/** Words as compared: no case, accents, punctuation. */
function tokens(text: string): { written: string; bare: string }[] {
  return text
    .normalize("NFC")
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean)
    .map((written) => ({ written, bare: written.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "") }));
}

/** "a", "der", "to" belong to the dictionary form, not to the word itself. */
function core(word: string): string[] {
  const all = tokens(withoutNotes(word)).map((token) => token.bare);
  // "l" is what is left of "l'ombrello".
  const own = all.filter((token, i) => !REFLEXIVES.has(token) && (i > 0 || !(LEADS.has(token) || token === "l")));
  return own.length > 0 ? own : all;
}

/** Sees through endings only: "interviewer" is "interview", but "teaches" is a fair way to describe a "teacher". */
function sameStem(said: string, word: string): boolean {
  if (said === word) return true;
  if (word.length < MIN_STEM) return false;
  // The last vowel is the ending itself in "собеседование" and "machine".
  const stem = word.replace(/[aeiouyаеиоуыэюя]$/u, "");
  return said.startsWith(stem) && said.length - stem.length <= MAX_ENDING;
}

/**
 * The part of the description that gives the word away, as the learner wrote it; null when there is none. A phrase is
 * given away only whole: "a wall between two houses" is a fair description of a party wall.
 */
export function spokenWord(description: string, word: string): string | null {
  const said = tokens(description);
  const parts = core(word);
  const found = parts.map((part) => said.find(({ bare }) => sameStem(bare, part)));
  return found.length > 0 && found.every(Boolean) ? [...new Set(found.map((token) => token?.written))].join(" ") : null;
}

/** Equal for the same word whatever its article, case or accents. */
export function wordKey(word: string): string {
  return core(word).join(" ");
}

export function sameWord(a: string, b: string): boolean {
  const left = wordKey(a);
  return left !== "" && left === wordKey(b);
}
