import type { TalkMistake } from "./talk-transcript";

// Talking to the tutor, and the mistakes it finds, as the server gives them.

export interface TalkReview {
  summary: string;
  naturalPhrases: { phrase: string; meaning: string }[];
  newWords: { phrase: string; meaning: string }[];
}

export interface TalkDetail {
  id: string;
  lang: string;
  topic: string | null;
  status: "live" | "ended" | "reviewed";
  speechSec: number;
  startedAt: string;
  review: TalkReview | null;
  turns: { id: number; role: "user" | "assistant"; text: string }[];
  mistakes: (TalkMistake & { turnId: number | null })[];
}

export interface TalkHistory {
  /** Null = no monthly cap. */
  remainingSec: number | null;
  limited: boolean;
  voices: string[];
  /** Everyday situations the tutor can play; a session whose topic is one of them is named by it. */
  scenes: string[];
  /** Ways the tutor can talk; none picked is the default tone. */
  tones: string[];
  maxToneChars: number;
  /** Languages that speak with one voice of their own: no voice to pick for them. */
  fixedVoiceLangs: string[];
  timing: { pauseMs: number; helpAfterMs: number; maxTurnSec: number };
  items: {
    id: string;
    lang: string;
    topic: string | null;
    status: "live" | "ended" | "reviewed";
    speechSec: number;
    startedAt: string;
    turnCount: number;
    mistakeCount: number;
  }[];
}

export interface MistakeCard {
  id: number;
  source: "conversation" | "grammar_check";
  sessionId: string | null;
  lang: string;
  context: string;
  fragment: string;
  correction: string;
  category: string;
  categoryLabel: string;
  explanation: string;
  example: string;
  streak: number;
  resolved: boolean;
  createdAt: string;
}

export interface MistakesPage {
  totals: { open: number; resolved: number };
  dueCount: number;
  resolveStreak: number;
  categories: { category: string; count: number; label: string }[];
  items: MistakeCard[];
  nextOffset: number | null;
}
