/** What two friends have said about climbing side by side; null: nothing yet. */
export interface ClimbConsent {
  friendId: number;
  mine: boolean | null;
  theirs: boolean | null;
}

/** Each of the two answers for themselves. It lasts no longer than the friendship. */
export interface ClimbCompanionRepository {
  list(userId: number): Promise<ClimbConsent[]>;
  answer(userId: number, friendId: number, yes: boolean): Promise<void>;
  /** Takes the learner's answer back, and the friend's yes with it. A friend's no stays: it outlives being asked again. */
  forget(userId: number, friendId: number): Promise<void>;
  /** Friends whose yes waits for this learner's answer. */
  countAsks(userId: number): Promise<number>;
}
