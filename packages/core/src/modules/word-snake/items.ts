/** What the learner assembles: one word letter by letter, every other word of a phrase as one whole tile. */
export type SnakeToken = { type: "letter" | "tile"; value: string };

export type SnakeItemKind = "word" | "phrasal_verb" | "expression";

export interface SnakeItem {
  /** The dictionary entry the item came from; null for a ready-made word that is not saved. */
  entryId: number | null;
  /** The ready-made word the item came from (`StarterWord.id`). */
  starterId?: string;
  answer: string;
  clue: string;
  clueLang?: string;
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
  "up",
  "out",
  "off",
  "in",
  "on",
  "down",
  "away",
  "over",
  "back",
  "around",
  "along",
  "after",
  "for",
  "into",
  "through",
  "with",
];

function words(answer: string): string[] {
  return answer.normalize("NFC").trim().split(/\s+/).filter(Boolean);
}

const letterCount = (word: string): number => Array.from(word.toUpperCase()).length;

/**
 * A phrasal verb spells its verb, so the particle stays a choice. Any other phrase spells its longest
 * word: the first one would spell the article of "das Haus" and give the noun away.
 */
function spelledIndex(parts: readonly string[], kind: SnakeItemKind): number {
  if (kind === "phrasal_verb") return 0;
  return parts.reduce((best, word, i) => (letterCount(word) > letterCount(parts[best] as string) ? i : best), 0);
}

export function snakeTokens({ answer, kind }: Pick<SnakeItem, "answer" | "kind">): SnakeToken[] {
  const parts = words(answer);
  const spelled = spelledIndex(parts, kind);
  return parts.flatMap((word, i): SnakeToken[] =>
    i === spelled
      ? Array.from(word.toUpperCase(), (value) => ({ type: "letter", value }))
      : [{ type: "tile", value: word }],
  );
}

export function isPlayable({ answer, kind }: Pick<SnakeItem, "answer" | "kind">, difficulty: SnakeDifficulty): boolean {
  const parts = words(answer);
  if (parts.length === 0 || parts.length > MAX_WORDS || !parts.every((w) => LETTERS_ONLY.test(w))) return false;
  const spelled = spelledIndex(parts, kind);
  const letters = letterCount(parts[spelled] as string);
  if (letters < difficulty.minLetters || letters > difficulty.maxLetters) return false;
  return parts.every((w, i) => i === spelled || Array.from(w).length <= MAX_TILE_LETTERS);
}

export function snakeItemKind(answer: string, languageCode: string): SnakeItemKind {
  const [, ...rest] = words(answer).map((w) => w.toLowerCase());
  if (rest.length === 0) return "word";
  if (languageCode === "en" && rest.every((w) => ENGLISH_PARTICLES.includes(w))) return "phrasal_verb";
  return "expression";
}

export const sameToken = (a: SnakeToken, b: SnakeToken): boolean => a.type === b.type && a.value === b.value;
