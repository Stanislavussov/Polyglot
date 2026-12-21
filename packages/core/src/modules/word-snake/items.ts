/** What the learner assembles: the first word letter by letter, every later word as one whole tile. */
export type SnakeToken = { type: "letter" | "tile"; value: string };

export type SnakeItemKind = "word" | "phrasal_verb" | "expression";

export interface SnakeItem {
  /** The dictionary entry the item came from; null for sample content. */
  entryId: number | null;
  answer: string;
  clue: string;
  kind: SnakeItemKind;
}

export interface SnakeDifficulty {
  minLetters: number;
  maxLetters: number;
  /** Wrong whole-word tiles laid on the board. */
  decoys: number;
  autoHintAfterMisses: number;
}

const BEGINNER: SnakeDifficulty = { minLetters: 3, maxLetters: 6, decoys: 1, autoHintAfterMisses: 1 };
const INTERMEDIATE: SnakeDifficulty = { minLetters: 3, maxLetters: 8, decoys: 2, autoHintAfterMisses: 2 };
const ADVANCED: SnakeDifficulty = { minLetters: 4, maxLetters: 10, decoys: 3, autoHintAfterMisses: 3 };

/** The learner's stated CEFR level sets how long a word may be and how many traps the board holds. */
export function snakeDifficulty(level: string): SnakeDifficulty {
  const band = level.trim().toUpperCase().slice(0, 1);
  if (band === "A") return BEGINNER;
  if (band === "C") return ADVANCED;
  // B1 is the level every learning language starts at (schema default), so unknown values land there too.
  return INTERMEDIATE;
}

const MAX_WORDS = 4;
/** A whole-word tile must still read at the smallest type size on a 390px phone. */
const MAX_TILE_LETTERS = 6;
const LETTERS_ONLY = /^\p{L}+$/u;

export const ENGLISH_PARTICLES = [
  "UP",
  "OUT",
  "OFF",
  "IN",
  "ON",
  "DOWN",
  "AWAY",
  "OVER",
  "BACK",
  "AROUND",
  "ALONG",
  "AFTER",
  "FOR",
  "INTO",
  "THROUGH",
  "WITH",
];

function words(answer: string): string[] {
  return answer.normalize("NFC").trim().split(/\s+/).filter(Boolean);
}

export function snakeTokens(answer: string): SnakeToken[] {
  const [head = "", ...rest] = words(answer).map((w) => w.toUpperCase());
  return [
    ...Array.from(head, (value): SnakeToken => ({ type: "letter", value })),
    ...rest.map((value): SnakeToken => ({ type: "tile", value })),
  ];
}

export function isPlayable(answer: string, difficulty: SnakeDifficulty): boolean {
  const parts = words(answer);
  const [head, ...rest] = parts;
  if (!head || parts.length > MAX_WORDS || !parts.every((w) => LETTERS_ONLY.test(w))) return false;
  const letters = Array.from(head.toUpperCase()).length;
  if (letters < difficulty.minLetters || letters > difficulty.maxLetters) return false;
  return rest.every((w) => Array.from(w).length <= MAX_TILE_LETTERS);
}

export function snakeItemKind(answer: string, languageCode: string): SnakeItemKind {
  const [, ...rest] = words(answer).map((w) => w.toUpperCase());
  if (rest.length === 0) return "word";
  if (languageCode === "en" && rest.every((w) => ENGLISH_PARTICLES.includes(w))) return "phrasal_verb";
  return "expression";
}

export const sameToken = (a: SnakeToken, b: SnakeToken): boolean => a.type === b.type && a.value === b.value;
