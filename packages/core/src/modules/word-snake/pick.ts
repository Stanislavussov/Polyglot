import type { UserLearningLanguage } from "../../ports/user.repository.js";
import type { SrsDueVocabularyCard } from "../../ports/vocabulary.repository.js";
import { isPlayable, type SnakeItem, snakeDifficulty, snakeItemKind } from "./items.js";

export const SNAKE_ITEMS_PER_GAME = 10;
const DEFAULT_LEVEL = "B1";

export interface SnakeCandidates {
  /** Due review cards first, as the repository orders them, then not-yet-due ones. */
  due: readonly SrsDueVocabularyCard[];
  ahead: readonly SrsDueVocabularyCard[];
  /** The learner's studied languages, main one first; it wins a tie. */
  learningLangs: readonly string[];
  /** Stated CEFR levels; a language without one plays at B1, the level every language starts at. */
  levels: readonly UserLearningLanguage[];
  languageCodeOf: (languageId: number) => string | undefined;
}

export interface SnakePick {
  languageCode: string;
  level: string;
  items: SnakeItem[];
}

interface Candidate {
  languageCode: string;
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
  const [answer, clue, languageCode] =
    source && learning.has(source)
      ? [card.original, card.text, source]
      : target && learning.has(target)
        ? [card.text, card.original, target]
        : [null, null, null];
  if (!answer || !clue || !languageCode) return null;
  return { languageCode, item: { entryId: card.entryId, answer, clue, kind: snakeItemKind(answer, languageCode) } };
}

/**
 * One game in one language: the studied language with the most words that fit the learner's
 * level, due words first, one item per dictionary entry. Null when nothing fits.
 */
export function pickSnakeItems(source: SnakeCandidates, count = SNAKE_ITEMS_PER_GAME): SnakePick | null {
  const levelOf = new Map(source.levels.map((l) => [l.languageCode, l.proficiencyLevel]));
  const learning = new Set(source.learningLangs);
  const playable = [...source.due, ...source.ahead]
    .map((card) => candidateOf(card, learning, source.languageCodeOf))
    .filter((c): c is Candidate => c !== null)
    .filter((c) => isPlayable(c.item.answer, snakeDifficulty(levelOf.get(c.languageCode) ?? DEFAULT_LEVEL)));

  const perLanguage = new Map<string, number>();
  for (const c of playable) perLanguage.set(c.languageCode, (perLanguage.get(c.languageCode) ?? 0) + 1);
  const languageCode = [...learning].reduce<string | null>(
    (best, code) => ((perLanguage.get(code) ?? 0) > (best ? (perLanguage.get(best) ?? 0) : 0) ? code : best),
    null,
  );
  if (!languageCode) return null;

  const seenEntries = new Set<number>();
  const seenAnswers = new Set<string>();
  const items: SnakeItem[] = [];
  for (const { item, languageCode: code } of playable) {
    if (items.length >= count) break;
    const key = item.answer.trim().toLowerCase();
    if (code !== languageCode || seenEntries.has(item.entryId as number) || seenAnswers.has(key)) continue;
    seenEntries.add(item.entryId as number);
    seenAnswers.add(key);
    items.push(item);
  }
  return { languageCode, level: levelOf.get(languageCode) ?? DEFAULT_LEVEL, items };
}
