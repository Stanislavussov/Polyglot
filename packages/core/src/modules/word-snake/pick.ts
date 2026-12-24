import type { UserLearningLanguage } from "../../ports/user.repository.js";
import type { SrsDueVocabularyCard } from "../../ports/vocabulary.repository.js";
import type { StarterWord } from "../starter-words/starter-words.js";
import { MAX_CLUE_LETTERS, nativeClues } from "./clues.js";
import { isPlayable, type SnakeItem, snakeDifficulty, snakeItemKind } from "./items.js";

export const SNAKE_ITEMS_PER_GAME = 10;
const DEFAULT_LEVEL = "B1";

export interface SnakeCandidates {
  /** Due review cards first, as the repository orders them, then not-yet-due ones. */
  due: readonly SrsDueVocabularyCard[];
  ahead: readonly SrsDueVocabularyCard[];
  /** Clues are always in it: a word with no meaning in it at hand is not dealt. */
  nativeLang?: string;
  /** Entries already played this visit: they come last, so "play again" brings new words first. */
  seen?: readonly number[];
  /** Ready-made words already played. Given, the ones not played yet come before the learner's own played ones. */
  seenStarters?: readonly string[];
  /** The learner's choice; ignored unless they study it. Without one, the language with the most words is played. */
  language?: string;
  /** Ready-made words for a language, not in the dictionary: they fill the places the learner's own words leave. */
  startersFor?: (languageCode: string, level: string) => readonly StarterWord[];
  /** The learner's studied languages, main one first; it wins a tie. */
  learningLangs: readonly string[];
  /** Stated CEFR levels; a language without one plays at B1, the level every language starts at. */
  levels: readonly UserLearningLanguage[];
  languageCodeOf: (languageId: number) => string | undefined;
  /** What a word must be to be dealt; by default, to fit the snake's letter board at the learner's level. */
  fits?: (item: SnakeItem, level: string) => boolean;
}

export interface SnakePick {
  languageCode: string;
  level: string;
  items: SnakeItem[];
}

const fitsSnake = (item: SnakeItem, level: string): boolean =>
  isPlayable(item, snakeDifficulty(level)) && Array.from(item.clue).length <= MAX_CLUE_LETTERS;

interface Candidate {
  languageCode: string;
  item: SnakeItem;
}

/** The side of a card in a language the learner studies is spelled; its native meaning is the clue. */
function candidateOf(
  card: SrsDueVocabularyCard,
  learning: ReadonlySet<string>,
  codeOf: SnakeCandidates["languageCodeOf"],
  native: { lang: string; clues: ReadonlyMap<number, string> } | null,
): Candidate | null {
  if (card.inputType === "sentence") return null;
  const source = codeOf(card.sourceLangId);
  const target = codeOf(card.targetLangId);
  const [answer, otherSide, languageCode, otherLang] =
    source && learning.has(source)
      ? [card.original, card.text, source, target]
      : target && learning.has(target)
        ? [card.text, card.original, target, source]
        : [null, null, null];
  const clue = native ? native.clues.get(card.entryId) : otherSide;
  const clueLang = native ? native.lang : otherLang;
  if (!answer || !clue || !languageCode) return null;
  const kind = snakeItemKind(answer, languageCode);
  return {
    languageCode,
    item: { entryId: card.entryId, answer, clue, kind, ...(clueLang ? { clueLang } : {}) },
  };
}

/**
 * One game in one language: the studied language with the most words that fit the learner's
 * level, due words first, one item per dictionary entry, then ready-made words up to a full game.
 * Null when nothing fits.
 */
export function pickSnakeItems(source: SnakeCandidates, count = SNAKE_ITEMS_PER_GAME): SnakePick | null {
  const levelOf = new Map(source.levels.map((l) => [l.languageCode, l.proficiencyLevel]));
  const chosen = source.learningLangs.filter((code) => code === source.language);
  const fits = source.fits ?? fitsSnake;
  const learning = new Set(chosen.length > 0 ? chosen : source.learningLangs);
  const cards = [...source.due, ...source.ahead];
  const native = source.nativeLang
    ? { lang: source.nativeLang, clues: nativeClues(cards, source.nativeLang, source.languageCodeOf) }
    : null;
  const playable = cards
    .map((card) => candidateOf(card, learning, source.languageCodeOf, native))
    .filter((c): c is Candidate => c !== null)
    .filter((c) => fits(c.item, levelOf.get(c.languageCode) ?? DEFAULT_LEVEL));

  const perLanguage = new Map<string, number>();
  for (const c of playable) perLanguage.set(c.languageCode, (perLanguage.get(c.languageCode) ?? 0) + 1);
  const languageCode = [...learning].reduce<string | null>(
    (best, code) => ((perLanguage.get(code) ?? 0) > (best ? (perLanguage.get(best) ?? 0) : 0) ? code : best),
    source.learningLangs.find((code) => learning.has(code)) ?? null,
  );
  if (!languageCode) return null;
  const level = levelOf.get(languageCode) ?? DEFAULT_LEVEL;

  const keyOf = (item: SnakeItem): string => item.answer.trim().toLowerCase();
  const own = playable.filter((c) => c.languageCode === languageCode).map((c) => c.item);
  const ownAnswers = new Set(own.map(keyOf));
  const readyMade = (source.startersFor?.(languageCode, level) ?? [])
    .map(
      (word): SnakeItem => ({
        entryId: null,
        starterId: word.id,
        answer: word.text,
        clue: word.translation,
        kind: snakeItemKind(word.text, languageCode),
        ...(source.nativeLang ? { clueLang: source.nativeLang } : {}),
      }),
    )
    // A saved word is dealt as the learner's own, never as a new one.
    .filter((item) => !ownAnswers.has(keyOf(item)) && fits(item, level));

  const played = new Set<number | null>(source.seen);
  const playedReadyMade = new Set<string | undefined>(source.seenStarters);
  const isNew = (item: SnakeItem): boolean =>
    item.entryId === null ? !playedReadyMade.has(item.starterId) : !played.has(item.entryId);
  const ownInTurn = [...own.filter(isNew), ...own.filter((item) => !isNew(item))];
  const ordered = source.seenStarters
    ? [...own.filter(isNew), ...readyMade.filter(isNew), ...[...own, ...readyMade].filter((item) => !isNew(item))]
    : [...ownInTurn, ...readyMade];

  const usedEntries = new Set<number>();
  const usedAnswers = new Set<string>();
  const items: SnakeItem[] = [];
  for (const item of ordered) {
    if (items.length >= count) break;
    const key = keyOf(item);
    if (usedAnswers.has(key) || (item.entryId !== null && usedEntries.has(item.entryId))) continue;
    if (item.entryId !== null) usedEntries.add(item.entryId);
    usedAnswers.add(key);
    items.push(item);
  }
  return items.length > 0 ? { languageCode, level, items } : null;
}
