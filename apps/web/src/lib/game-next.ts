import { ALL_LANGUAGES } from "@polyglot/core/word-snake";
import { type GamePage, games, isGame, type LearnFeatures, type LearnMode } from "../vue/learn-modes";
import type { MissedWordsGame } from "./missed-words";

/** The one thing offered beside "Play again" when a game is over. */
export type GameNext =
  | { kind: "plan"; href: string }
  | { kind: "words"; href: string; mode: LearnMode; to: MissedWordsGame }
  | { kind: "other"; href: string; mode: LearnMode };

export interface FinishedGame {
  game: GamePage;
  /** What it was played in: a studied language, or `ALL_LANGUAGES`. */
  language: string;
  /** Opened as a part of the day's plan. */
  fromPlan: boolean;
  /** Whether there are missed words that the game of `WORDS_MEET_IN` can deal. */
  missed: boolean;
  features: LearnFeatures;
  /** Finished on this device, the latest last. */
  finished: readonly GamePage[];
}

const PLAN = "/path/";

/** Another way to meet the same word: letters after a picture, a choice after spelling or describing. */
const WORDS_MEET_IN: Partial<Record<GamePage, MissedWordsGame>> = { snake: "feed", feed: "snake", explain: "feed" };

export function gameNext({ game, language, fromPlan, missed, features, finished }: FinishedGame): GameNext | null {
  if (fromPlan) return { kind: "plan", href: PLAN };
  const open = games(features).filter(({ page }) => page !== game && features.access(page) === "ok");
  const to = WORDS_MEET_IN[game];
  const forWords = missed && open.find(({ page }) => page === to);
  if (to && forWords) return { kind: "words", href: forWords.href, mode: forWords, to };
  const inEnglish = language === "en" || language === ALL_LANGUAGES;
  const turn = ({ page }: LearnMode) => finished.findIndex((played) => played === page);
  const [other] = open.filter(({ needs }) => !needs || inEnglish).sort((a, b) => turn(a) - turn(b));
  return other ? { kind: "other", href: other.href, mode: other } : null;
}

const KEY = "polyglot.gamesFinished";

function finishedBefore(): GamePage[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(kept) ? kept.filter(isGame) : [];
  } catch {
    return [];
  }
}

/** Every game finished on this device, this one now the latest. */
export function noteFinished(game: GamePage): GamePage[] {
  const finished = [...finishedBefore().filter((page) => page !== game), game];
  try {
    localStorage.setItem(KEY, JSON.stringify(finished));
  } catch {
    // Storage off: the first game of the list is offered each time.
  }
  return finished;
}
