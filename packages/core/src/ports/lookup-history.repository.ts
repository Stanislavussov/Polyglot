/** A word looked up on a page, kept in the account only for learners who switched that on in their extension. */
export interface LookupVisit {
  text: string;
  translation: string | null;
  /** The sentence the word stood in. */
  context: string | null;
  url: string | null;
  title: string | null;
}

export interface StoredLookupVisit extends LookupVisit {
  id: number;
  lookedUpAt: Date;
}

export interface LookupHistoryRepository {
  /** The same word on the same page moves to the top instead of repeating. The oldest give way at the cap. */
  add(userId: number, visit: LookupVisit): Promise<void>;
  /** Newest first, `limit` at a time, from before the given entry. */
  list(userId: number, limit: number, beforeId?: number): Promise<StoredLookupVisit[]>;
  remove(userId: number, id: number): Promise<void>;
  /** The extension knows its words by what they are, not by our ids. */
  removeWord(userId: number, word: Pick<LookupVisit, "text" | "url">): Promise<void>;
  clear(userId: number): Promise<void>;
}
