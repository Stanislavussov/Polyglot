import type { LearnerProfile } from "./learner-profile.repository.js";
import type { WordToShare } from "./shared-word.repository.js";

/**
 * One row per pair of learners. "declined" is known to the one who declined only; "withdrawn" is a declined request its
 * sender took back, kept so that asking again does not reach a person who already said no.
 */
export type FriendshipStatus = "waiting" | "friends" | "declined" | "withdrawn";

export interface Friendship {
  requestedBy: number;
  status: FriendshipStatus;
}

export interface FriendRecord extends Friendship, LearnerProfile {
  userId: number;
}

/** Whose link it is, and the word it brings when it was made to share one. */
export interface Inviter extends LearnerProfile {
  userId: number;
  wordLink: { id: number; word: WordToShare } | null;
  /** The link calls to climb together, and its owner did make one that does. */
  climb: boolean;
}

export interface FriendRepository {
  /** Every pair the learner is in, newest first; people whose account is switched off are left out. */
  list(userId: number): Promise<FriendRecord[]>;
  /** Requests from others that wait for this learner's answer. */
  countIncoming(userId: number): Promise<number>;
  /** By `checkNickname`'s key; null when nobody active has that name. */
  findByNickname(nicknameKey: string): Promise<number | null>;
  /**
   * Replaces the pair's friendship with what `decide` returns (null = none), one change at a time for both people.
   * `unanswered`: how many of the learner's own requests have no yes yet.
   */
  change(
    userId: number,
    otherId: number,
    decide: (current: Friendship | null, unanswered: number) => Friendship | null,
  ): Promise<void>;
  /**
   * The learner's working link, kept until `expiresAt`; `newToken` is used only when they have none. `climb`: they mean to
   * climb with whoever takes it; stays true as long as the link lives.
   */
  keepInvite(userId: number, newToken: string, expiresAt: Date, now: Date, climb?: boolean): Promise<string>;
  findInviter(token: string, now: Date): Promise<Inviter | null>;
  /** Closes every link of theirs, the ones with a word too: any of them makes friends. */
  dropInvites(userId: number): Promise<void>;
}
