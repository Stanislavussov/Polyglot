import { type GameNext, gameNext } from "../lib/game-next";
import { type GamePage, isGame, type LearnFeatures } from "../lib/learn-modes";
import type { GameWordRef } from "./game-words";
import { keep, readKept } from "./kept";
import { handOver } from "./missed-words";
import type { DeviceStorage } from "./ports";

const KEY = "polyglot.gamesFinished";

/** Every game finished on this device, this one now the latest. */
export function noteFinished(storage: DeviceStorage, game: GamePage): GamePage[] {
  const kept = readKept<unknown>(storage, KEY);
  const before = Array.isArray(kept) ? kept.filter(isGame) : [];
  const finished = [...before.filter((page) => page !== game), game];
  keep(storage, KEY, finished);
  return finished;
}

export interface GameOver {
  /** The one thing offered beside "Play again". */
  next: GameNext | null;
  /** The learner goes there: the words saved or removed on this screen meanwhile go as they are now. */
  follow: (missed: readonly GameWordRef[]) => void;
}

export function createGameOver(
  { storage }: { storage: DeviceStorage },
  played: {
    game: GamePage;
    /** What it was played in: a studied language, or `ALL_LANGUAGES`. */
    language: string;
    fromPlan: boolean;
    missed: boolean;
    features: LearnFeatures;
  },
): GameOver {
  const next = gameNext({ ...played, finished: noteFinished(storage, played.game) });
  return {
    next,
    follow(missed) {
      if (next?.kind === "words") handOver(storage, next.to, played.language, missed);
    },
  };
}
