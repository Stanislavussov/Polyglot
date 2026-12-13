/**
 * Live voice conversations (Task 90): one session per call, its turns verbatim, and the
 * post-call review. Audio is never stored — only text.
 */

export type ConversationStatus = "live" | "ended" | "reviewed";
export type ConversationRole = "user" | "assistant";

export interface ConversationPhrase {
  phrase: string;
  meaning: string;
}

export interface ConversationReview {
  summary: string;
  /** How a native speaker would have said what the learner meant. */
  naturalPhrases: ConversationPhrase[];
  /** Words from the talk worth saving to the dictionary. */
  newWords: ConversationPhrase[];
}

export interface ConversationSession {
  id: string;
  userId: number;
  lang: string;
  topic: string | null;
  /** A CONVERSATION_TONES id, the learner's own description, or null for the default tone. */
  tone: string | null;
  voice: string;
  status: ConversationStatus;
  speechSec: number;
  review: ConversationReview | null;
  startedAt: Date;
  endedAt: Date | null;
  lastActivityAt: Date;
}

export interface ConversationTurn {
  id: number;
  sessionId: string;
  role: ConversationRole;
  text: string;
  createdAt: Date;
}

export interface ConversationListItem {
  id: string;
  lang: string;
  topic: string | null;
  status: ConversationStatus;
  speechSec: number;
  startedAt: Date;
  lastActivityAt: Date;
  turnCount: number;
  mistakeCount: number;
}

export interface ConversationRepository {
  createSession(input: {
    userId: number;
    lang: string;
    topic: string | null;
    tone: string | null;
    voice: string;
  }): Promise<ConversationSession>;
  /** Null when the session does not exist or belongs to someone else. */
  getSession(id: string, userId: number): Promise<ConversationSession | null>;
  getTurns(sessionId: string): Promise<ConversationTurn[]>;
  appendTurn(input: { sessionId: string; role: ConversationRole; text: string }): Promise<ConversationTurn>;
  updateTurnText(turnId: number, text: string): Promise<void>;
  deleteTurn(turnId: number): Promise<void>;
  /** Adds spoken seconds (both sides) and touches `lastActivityAt`. */
  addSpeech(sessionId: string, seconds: number): Promise<void>;
  finish(sessionId: string, input: { status: ConversationStatus; review: ConversationReview | null }): Promise<void>;
  list(userId: number, limit: number): Promise<ConversationListItem[]>;
  /** Spoken seconds across the learner's sessions started at or after `since`. */
  speechSecondsSince(userId: number, since: Date): Promise<number>;
  /**
   * Marks up to `limit` reviewed sessions that ended at or after `endedAfter` as sent and returns
   * them. Claimed before sending, so two sweeps never deliver one review twice.
   */
  claimUnsentReviews(input: { endedAfter: Date; limit: number }): Promise<ConversationSession[]>;
}
