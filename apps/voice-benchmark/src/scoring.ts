import type { SttCase } from "./cases.js";

/** Lower-case, drop punctuation and the stress mark, collapse spaces: transcribers differ in all three. */
export function normalizeForMatch(text: string, lang: string): string {
  return (
    text
      .normalize("NFC")
      // Cyrillic stress marks only: in Latin scripts U+0301 is part of the letter (Polish ó, Czech á).
      .replace(/(?<=\p{Script=Cyrillic})\u0301/gu, "")
      .toLocaleLowerCase(lang)
      .replaceAll("ё", "е")
      .replace(/[^\p{L}\p{N}'’\s]+/gu, " ")
      .replaceAll("’", "'")
      .replace(/\s+/gu, " ")
      .trim()
  );
}

function containsPhrase(haystack: string, phrase: string, lang: string): boolean {
  return ` ${haystack} `.includes(` ${normalizeForMatch(phrase, lang)} `);
}

/**
 * kept — the mistake reached the text, so the tutor can show it;
 * tidied — the transcriber corrected it, the worst outcome: the learner never learns they erred;
 * lost — neither form came through (misheard), which says more about the speaker voice than the model.
 */
export type MistakeOutcome = "kept" | "tidied" | "lost";

export function scoreMistake(transcript: string, sttCase: SttCase): MistakeOutcome {
  const text = normalizeForMatch(transcript, sttCase.lang);
  if (sttCase.keep.every((fragment) => containsPhrase(text, fragment, sttCase.lang))) return "kept";
  if (sttCase.tidy.some((fragment) => containsPhrase(text, fragment, sttCase.lang))) return "tidied";
  return "lost";
}

export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index] ?? 0;
}

export interface TurnEndTally {
  total: number;
  correct: number;
  /** Said "finished" while the learner was mid-thought: the tutor would cut them off. */
  cutOffs: number;
  /** Said "unfinished" after a finished turn: the tutor waits until the learner taps "I'm done". */
  needlessWaits: number;
}

export function tallyTurnEnd(results: readonly { expected: boolean; predicted: boolean }[]): TurnEndTally {
  let correct = 0;
  let cutOffs = 0;
  let needlessWaits = 0;
  for (const { expected, predicted } of results) {
    if (expected === predicted) correct += 1;
    else if (predicted) cutOffs += 1;
    else needlessWaits += 1;
  }
  return { total: results.length, correct, cutOffs, needlessWaits };
}

/** Deterministic so a re-rendered page keeps the same blind order; FNV-1a is plenty for shuffling labels. */
export function seededOrder<T>(items: readonly T[], seed: string): T[] {
  let state = 2166136261;
  for (const char of seed) state = Math.imul(state ^ (char.codePointAt(0) ?? 0), 16777619) >>> 0;
  const next = () => {
    state = Math.imul(state ^ (state >>> 15), 2246822507) >>> 0;
    state = Math.imul(state ^ (state >>> 13), 3266489909) >>> 0;
    state = (state ^ (state >>> 16)) >>> 0;
    return state / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    const held = out[i] as T;
    out[i] = out[j] as T;
    out[j] = held;
  }
  return out;
}
