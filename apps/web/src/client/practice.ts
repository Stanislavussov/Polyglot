import type { PracticeMode, PracticeStep } from "@polyglot/core/practice";
import type { FeedResult } from "@polyglot/core/word-feed";
import type { SnakeResult } from "@polyglot/core/word-snake";
import type { Outbox } from "./outbox";
import type { Ids } from "./ports";

export interface PlayedWord {
  entryId: number | null;
  starterId?: string;
  lang: string;
}

export type PracticeAnswer = ({ game: "snake"; result: SnakeResult } | { game: "feed"; result: FeedResult }) & {
  /** Only a record: the answer is too weak a sign to move the word's schedule. */
  practice?: boolean;
  misses?: number;
  /** What was answered instead. */
  given?: string;
};

/**
 * The one way every game and mode reports what the learner did: how far they got (`step`) and how each word went
 * (`answer`). A new mode calls these and is in the analysis; cards are answered through their own route.
 */
export interface Practice {
  step: (mode: PracticeMode, step: PracticeStep) => void;
  answer: (word: PlayedWord, answer: PracticeAnswer) => void;
  /** Sends the answers a page from before the outbox kept with its own game. */
  adopt: (game: "snake" | "feed", unsent: readonly { entryId: number; result: string }[]) => void;
}

export function createPractice({ outbox, ids }: { outbox: Pick<Outbox, "post">; ids: Ids }): Practice {
  const at = () => new Date().toISOString();
  return {
    step: (mode, step) => outbox.post("/practice/steps", { mode, step, at: at() }),
    answer(word, { game, ...answer }) {
      const body = { ...answer, answerId: ids.next(), at: at() };
      if (word.entryId !== null) outbox.post(`/games/${game}/words/${word.entryId}`, { ...body, lang: word.lang });
      else if (word.starterId)
        outbox.post(`/games/${game}/starters/played`, { ...body, id: word.starterId, language: word.lang });
    },
    adopt(game, unsent) {
      for (const { entryId, result } of unsent) outbox.post(`/games/${game}/words/${entryId}`, { result });
    },
  };
}
