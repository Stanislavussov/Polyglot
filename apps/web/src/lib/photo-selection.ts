import type { Box, PrintedWord } from "./photo-match";

/** A printed word that knows its neighbours: words are listed in reading order. */
export interface PlacedWord extends PrintedWord {
  line: number;
  /** A column, a menu item, a paragraph, cut where a word could not be read: the words of two of them never make a phrase. */
  paragraph: number;
}

/** Printed words taken together, by their places in the list; both ends included. */
export interface WordRange {
  from: number;
  to: number;
}

/** Longer than this the server takes it for a sentence, which is translated elsewhere and cannot be saved as a word. */
export const MAX_PHRASE_WORDS = 6;
export const MAX_PHRASE_LENGTH = 60;

/** The printed words as one text, without the punctuation around it; a word broken at the end of a line is whole again. */
export function rangeText(words: readonly PlacedWord[], { from, to }: WordRange): string {
  return words
    .slice(from, to + 1)
    .reduce((text, word, i, taken) => {
      const before = taken[i - 1];
      if (!before) return word.text;
      const broken = before.line !== word.line && /\p{L}[-‐­¬]$/u.test(text) && /^\p{Ll}/u.test(word.text);
      return broken ? text.slice(0, -1) + word.text : `${text} ${word.text}`;
    }, "")
    .normalize("NFC")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, "");
}

/** From `anchor` towards `target`, as far as it still makes a phrase. */
export function extendTo(words: readonly PlacedWord[], anchor: number, target: number): WordRange {
  const step = target < anchor ? -1 : 1;
  let range = { from: anchor, to: anchor };
  for (let i = anchor + step; i !== target + step; i += step) {
    const next = { from: Math.min(anchor, i), to: Math.max(anchor, i) };
    if (!isPhrase(words, next)) break;
    range = next;
  }
  return range;
}

function isPhrase(words: readonly PlacedWord[], range: WordRange): boolean {
  const first = words[range.from];
  const last = words[range.to];
  return (
    first !== undefined &&
    last !== undefined &&
    first.paragraph === last.paragraph &&
    range.to - range.from < MAX_PHRASE_WORDS &&
    rangeText(words, range).length <= MAX_PHRASE_LENGTH
  );
}

/** The selection with one more word on that side; null where the phrase cannot grow. */
export function grownBy(words: readonly PlacedWord[], range: WordRange, side: "before" | "after"): WordRange | null {
  const next = side === "before" ? { ...range, from: range.from - 1 } : { ...range, to: range.to + 1 };
  return isPhrase(words, next) ? next : null;
}

/** One box a line, so a phrase that wraps is marked where it stands. */
export function rangeBoxes(words: readonly PlacedWord[], { from, to }: WordRange): Box[] {
  const lines = new Map<number, Box>();
  for (const { line, box } of words.slice(from, to + 1)) {
    const before = lines.get(line);
    lines.set(line, before ? around(before, box) : box);
  }
  return [...lines.values()];
}

function around(a: Box, b: Box): Box {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

export const overlaps = (a: WordRange, b: WordRange): boolean => a.from <= b.to && b.from <= a.to;
export const sameRange = (a: WordRange, b: WordRange): boolean => a.from === b.from && a.to === b.to;

/** What the reader makes of one printed word. */
export interface ReadWord extends PrintedWord {
  confidence: number;
}

/** Below this the reader is guessing at a stain or a drawing. */
const MIN_CONFIDENCE = 30;

/**
 * Paragraphs of lines of words, as one list. Numbers and signs stay: a phrase taken over them must keep them. A word
 * that could not be read ends the paragraph, or a phrase over it would silently lose a word.
 */
export function readingOrder(paragraphs: readonly (readonly (readonly ReadWord[])[])[]): PlacedWord[] {
  const placed: PlacedWord[] = [];
  let line = 0;
  let paragraph = 0;
  for (const lines of paragraphs) {
    paragraph++;
    for (const words of lines) {
      line++;
      for (const { text, box, confidence } of words) {
        if (confidence < MIN_CONFIDENCE) paragraph++;
        else placed.push({ text, box, line, paragraph });
      }
    }
  }
  return placed;
}

/** Whether there is anything to translate: a number alone is no word. */
export const hasLetters = (text: string): boolean => /\p{L}/u.test(text);
