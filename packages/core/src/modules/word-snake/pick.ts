import type { UserLearningLanguage } from "../../ports/user.repository.js";
import type { SrsDueVocabularyCard } from "../../ports/vocabulary.repository.js";
import type { StarterWord } from "../starter-words/starter-words.js";
import { isPlayable, type SnakeItem, snakeDifficulty, snakeItemKind } from "./items.js";

export const SNAKE_ITEMS_PER_GAME = 10;
const DEFAULT_LEVEL = "B1";

export interface SnakeCandidates {
  /** Due review cards first, as the repository orders them, then not-yet-due ones. */
  due: readonly SrsDueVocabularyCard[];
  ahead: readonly SrsDueVocabularyCard[];
  /** Clues are shown in it whenever the word was saved with a translation into it. */
  nativeLang?: string;
  /** Entries already played this visit: they come last, so "play again" brings new words first. */
  seen?: readonly number[];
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

interface Candidate {
  languageCode: string;
  clueLang: string | undefined;
  item: SnakeItem;
}

/** The side of a card in a language the learner studies is spelled; the other side is the clue. */
function candidateOf(
  card: SrsDueVocabularyCard,
  learning: ReadonlySet<string>,
  codeOf: SnakeCandidates["languageCodeOf"],
): Candidate | null {
  if (card.inputType === "sentence") return null;
  const source = codeOf(card.sourceLangId);
  const target = codeOf(card.targetLangId);
  const [answer, clue, languageCode, clueLang] =
    source && learning.has(source)
      ? [card.original, card.text, source, target]
      : target && learning.has(target)
        ? [card.text, card.original, target, source]
        : [null, null, null];
  if (!answer || !clue || !languageCode) return null;
  const kind = snakeItemKind(answer, languageCode);
  return {
    languageCode,
    clueLang,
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
  const fits = source.fits ?? ((item, level) => isPlayable(item, snakeDifficulty(level)));
  const learning = new Set(chosen.length > 0 ? chosen : source.learningLangs);
  const playable = [...source.due, ...source.ahead]
    .map((card) => candidateOf(card, learning, source.languageCodeOf))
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

  // A word saved in several languages has a card per language; the one clued in the native language stands for it.
  const native = new Map(
    playable
      .filter((c) => c.languageCode === languageCode && c.clueLang === source.nativeLang)
      .map((c) => [c.item.entryId, c.item]),
  );
  const played = new Set<number | null>(source.seen);
  const ordered = [
    ...playable.filter((c) => !played.has(c.item.entryId)),
    ...playable.filter((c) => played.has(c.item.entryId)),
  ];
  const usedEntries = new Set<number | null>();
  const usedAnswers = new Set<string>();
  const items: SnakeItem[] = [];
  for (const { item: candidate, languageCode: code } of ordered) {
    if (items.length >= count) break;
    const item = native.get(candidate.entryId) ?? candidate;
    const key = item.answer.trim().toLowerCase();
    if (code !== languageCode || usedEntries.has(item.entryId) || usedAnswers.has(key)) continue;
    usedEntries.add(item.entryId);
    usedAnswers.add(key);
    items.push(item);
  }
  for (const word of source.startersFor?.(languageCode, level) ?? []) {
    if (items.length >= count) break;
    const kind = snakeItemKind(word.text, languageCode);
    const key = word.text.toLowerCase();
    const item: SnakeItem = {
      entryId: null,
      starterId: word.id,
      answer: word.text,
      clue: word.translation,
      kind,
      ...(source.nativeLang ? { clueLang: source.nativeLang } : {}),
    };
    if (usedAnswers.has(key) || !fits(item, level)) continue;
    usedAnswers.add(key);
    items.push(item);
  }
  return items.length > 0 ? { languageCode, level, items } : null;
}
