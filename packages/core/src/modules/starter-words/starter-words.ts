import { A1_ROWS } from "./levels/a1.js";
import { A2_ROWS } from "./levels/a2.js";
import { B1_ROWS } from "./levels/b1.js";
import { B2_ROWS } from "./levels/b2.js";
import { C1_ROWS } from "./levels/c1.js";
import { C2_ROWS } from "./levels/c2.js";

/** The order of the language cells in every `levels/*.ts` row, after `kind|pos`. */
const LANGUAGES = ["en", "ru", "uk", "cs", "pl", "de", "fr", "es", "it", "pt", "kk"] as const;

const LEVEL_ROWS = { A1: A1_ROWS, A2: A2_ROWS, B1: B1_ROWS, B2: B2_ROWS, C1: C1_ROWS, C2: C2_ROWS } as const;

type StarterLevel = keyof typeof LEVEL_ROWS;

/** The level every learning language starts at (schema default). */
const DEFAULT_LEVEL: StarterLevel = "B1";

export interface StarterWord {
  /** The English cell: unique across all levels and the same for every language pair. */
  id: string;
  kind: "word" | "phrase";
  pos: "noun" | "verb" | "adj" | "adv" | "other";
  text: string;
  translation: string;
}

const isLevel = (level: string): level is StarterLevel => Object.hasOwn(LEVEL_ROWS, level);

/**
 * Ready-made words for a learner whose dictionary is too small to play with. They are not in the
 * dictionary and carry no review schedule. Empty when either language has no set.
 */
export function starterWords(level: string, learningLang: string, nativeLang: string): StarterWord[] {
  const wanted = level.trim().toUpperCase();
  return wordsOf(isLevel(wanted) ? wanted : DEFAULT_LEVEL, learningLang, nativeLang);
}

/** One ready-made word by its id, whatever its level: a client names a word, the server says what it is. */
export function findStarterWord(id: string, learningLang: string, nativeLang: string): StarterWord | null {
  for (const level of Object.keys(LEVEL_ROWS).filter(isLevel)) {
    const found = wordsOf(level, learningLang, nativeLang).find((word) => word.id === id);
    if (found) return found;
  }
  return null;
}

function wordsOf(level: StarterLevel, learningLang: string, nativeLang: string): StarterWord[] {
  const codes: readonly string[] = LANGUAGES;
  const text = codes.indexOf(learningLang);
  const translation = codes.indexOf(nativeLang);
  if (text < 0 || translation < 0 || text === translation) return [];
  return LEVEL_ROWS[level]
    .trim()
    .split("\n")
    .map((row) => {
      const [kind, pos, ...cells] = row.split("|");
      return {
        id: cells[0] as string,
        kind: kind as StarterWord["kind"],
        pos: pos as StarterWord["pos"],
        text: cells[text] as string,
        translation: cells[translation] as string,
      };
    });
}
