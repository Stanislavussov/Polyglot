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
  /** Set only in a game of several languages; otherwise the game's own language and level hold for every word. */
  lang?: string;
  level?: string;
  /** Whether its review is due now. Absent in a game kept from an older page, and in games that do not ask. */
  due?: boolean;
  /** Set where a missed word may be offered in another word game: whether that game could deal it. */
  elsewhere?: boolean;
}

export interface SnakeDifficulty {
  minLetters: number;
  maxLetters: number;
  /** Wrong whole-word tiles laid on the board. */
  decoys: number;
  autoHintAfterMisses: number;
}

// Never after the first miss, even for a beginner: it may be a stray swipe, and a hint makes the word "helped".
const BEGINNER: SnakeDifficulty = { minLetters: 3, maxLetters: 6, decoys: 1, autoHintAfterMisses: 2 };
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

/**
 * The dictionary files everything up to six words as a "phrase", so "I would like tea" reaches the game as one:
 * the length keeps sentences out.
 */
const MAX_WORDS = 3;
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

const letterCount = (word: string): number => Array.from(word).length;

/** "the table", "der Tisch" and "to throw" are one word each to a learner. */
export const LEADS: ReadonlySet<string> = new Set(
  "to a an the der die das ein eine le la les un une el los las una il lo gli i o os as um uma".split(" "),
);

export function isPhrase(text: string): boolean {
  const parts = words(text.toLowerCase());
  return parts.length > (LEADS.has(parts[0] ?? "") ? 2 : 1);
}

/** One letter, one tile: "ß" has no single capital ("SS"), so it stays as it is written. */
function capital(letter: string): string {
  const upper = letter.toUpperCase();
  return Array.from(upper).length === 1 ? upper : letter;
}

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
      ? Array.from(word, (letter) => ({ type: "letter", value: capital(letter) }))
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

/**
 * What a chain spells, in the answer's own capitals: the tiles are all capitals, but "das HAUS" would teach
 * a wrong spelling. A wrong letter takes the case of the place it stands in.
 */
export function spelledText(item: Pick<SnakeItem, "answer" | "kind">, tokens: readonly SnakeToken[]): string {
  const parts = words(item.answer);
  const written = Array.from(parts[spelledIndex(parts, item.kind)] ?? "");
  let letters = 0;
  return tokens.reduce((text, token, i) => {
    const spaced = i > 0 && (token.type === "tile" || tokens[i - 1]?.type === "tile");
    let value = token.value;
    if (token.type === "letter") {
      const own = written[letters++];
      if (own !== undefined && capital(own) === value) value = own;
      else if (own === undefined || own === own.toLowerCase()) value = value.toLowerCase();
    }
    return `${text}${spaced ? " " : ""}${value}`;
  }, "");
}

export const sameToken = (a: SnakeToken, b: SnakeToken): boolean => a.type === b.type && a.value === b.value;
