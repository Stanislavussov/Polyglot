/** Hears that something between friends has changed for a learner; what it was, their screen asks the normal API. */
export interface FriendNewsPort {
  /** Must not fail the write it follows, nor ask the database. */
  changed(learnerId: number): void;
}
