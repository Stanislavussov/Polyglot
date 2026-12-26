import { PLACEMENT_LEVELS, type PlacementLevel, type PlacementQuestion, placementQuestions } from "./questions.js";

/** Four of six: a learner who only guesses among three options gets there about one time in ten. */
export const PLACEMENT_PASS = 4;

/** Not the middle level: a beginner must not meet a wall of B1 sentences first. */
const FIRST_LEVEL: PlacementLevel = "A2";

export interface PlacementBlock {
  level: PlacementLevel;
  correct: number;
}

/** The learner stands between two levels. `from` null: still on the way to A1; `to` null: above all that is asked. */
export interface PlacementRange {
  from: PlacementLevel | null;
  to: PlacementLevel | null;
}

/** The next level to ask about, or null once a passed level has a failed one right above it, or the levels ran out. */
export function nextPlacementLevel(blocks: readonly PlacementBlock[]): PlacementLevel | null {
  const last = blocks.at(-1);
  if (!last) return FIRST_LEVEL;
  const step = last.correct >= PLACEMENT_PASS ? 1 : -1;
  const next = PLACEMENT_LEVELS[PLACEMENT_LEVELS.indexOf(last.level) + step];
  return next && !blocks.some((block) => block.level === next) ? next : null;
}

/** `from` is reached; the next level is the one right above it. */
export function rangeAbove(from: PlacementLevel | null): PlacementRange {
  return { from, to: PLACEMENT_LEVELS[from ? PLACEMENT_LEVELS.indexOf(from) + 1 : 0] ?? null };
}

export function placementRange(blocks: readonly PlacementBlock[]): PlacementRange {
  const passed = blocks
    .filter((block) => block.correct >= PLACEMENT_PASS)
    .map((b) => PLACEMENT_LEVELS.indexOf(b.level));
  return rangeAbove(PLACEMENT_LEVELS[Math.max(-1, ...passed)] ?? null);
}

/** Which side of the language is ahead. */
export type PlacementLean = "words" | "grammar" | "even";

/** In every level of the test; the other four ask for words and how they go together. */
const GRAMMAR_QUESTIONS = 2;
const LEVEL_QUESTIONS = 6;
/** With so few questions a smaller difference is chance. */
const CLEAR_DIFFERENCE = 0.3;

/** Null when no test stands behind the result: the level was only named. */
export function placementLean({
  answers,
  missed,
}: {
  answers: string;
  missed: readonly string[];
}): PlacementLean | null {
  if (!answers || !ANSWERS.test(answers)) return null;
  const levels = answers.length / LEVEL_QUESTIONS;
  const grammar = missed.filter((id) => /-g\d+$/.test(id)).length;
  const ahead =
    grammar / (levels * GRAMMAR_QUESTIONS) -
    (missed.length - grammar) / (levels * (LEVEL_QUESTIONS - GRAMMAR_QUESTIONS));
  if (Math.abs(ahead) < CLEAR_DIFFERENCE) return "even";
  return ahead > 0 ? "words" : "grammar";
}

/** The answer of a learner who does not know: wrong, and no guess. */
export const PLACEMENT_SKIP = "x";
const ANSWERS = /^[012x]*$/;

export type PlacementPlay =
  | { status: "ask"; questions: PlacementQuestion[] }
  | { status: "done"; range: PlacementRange; missed: string[] };

/** The three options in an order that is always the same for a question, so an answer can be kept as its number. */
export function placementOptions({ id, answer, wrong }: PlacementQuestion): string[] {
  const seed = [...id].reduce((sum, char) => sum * 31 + char.charCodeAt(0), 7) % 6;
  const options = [answer, ...wrong];
  const [first = ""] = options.splice(seed % 3, 1);
  return [first, ...(seed < 3 ? options : options.reverse())];
}

/**
 * Where a test stands after these answers, one character each: the number of an option or `x`. The answers are the whole
 * state, so the site and the bot keep nothing else, and a button pressed twice changes nothing. Null: no such test.
 */
export function playPlacement(lang: string, answers: string): PlacementPlay | null {
  if (!ANSWERS.test(answers)) return null;
  const blocks: PlacementBlock[] = [];
  const missed: string[] = [];
  let at = 0;
  for (let level = nextPlacementLevel(blocks); level; level = nextPlacementLevel(blocks)) {
    const questions = placementQuestions(lang, level);
    if (questions.length === 0) return null;
    const given = answers.slice(at, at + questions.length);
    if (given.length < questions.length) return { status: "ask", questions: questions.slice(given.length) };
    const wrong = questions.filter((question, i) => placementOptions(question)[Number(given[i])] !== question.answer);
    missed.push(...wrong.map(({ id }) => id));
    blocks.push({ level, correct: questions.length - wrong.length });
    at += questions.length;
  }
  return at === answers.length ? { status: "done", range: placementRange(blocks), missed } : null;
}
