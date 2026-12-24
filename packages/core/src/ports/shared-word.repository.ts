export interface WordMeaning {
  lang: string;
  text: string;
}

/** A word as it was when it was sent: later changes to the sender's dictionary do not rewrite the history. */
export interface WordToShare {
  original: string;
  sourceLang: string;
  inputType: "word" | "phrase" | "sentence";
  emoji: string | null;
  translations: WordMeaning[];
}

export interface SharedWord extends WordToShare {
  id: number;
  senderId: number;
  receiverId: number;
  /** The receiver's one emoji. */
  reaction: string | null;
  /** The receiver saved it and still keeps it in their dictionary. */
  saved: boolean;
  createdAt: Date;
}

export interface SharedWordRepository {
  /** Null when the sender has already sent `limit.words` since `limit.since`. */
  send(
    senderId: number,
    receiverId: number,
    word: WordToShare,
    limit: { since: Date; words: number },
  ): Promise<SharedWord | null>;
  find(id: number): Promise<SharedWord | null>;
  /** Both people's words, newest first, older than `beforeId` when given. */
  history(userId: number, otherId: number, beforeId: number | null, limit: number): Promise<SharedWord[]>;
  setTranslations(id: number, translations: WordMeaning[]): Promise<void>;
  setReaction(id: number, reaction: string | null): Promise<void>;
  setSavedEntry(id: number, entryId: number): Promise<void>;
  markSeen(receiverId: number, senderId: number): Promise<void>;
  /** Words not seen yet, by the friend who sent them. People who are no longer friends are left out. */
  countUnseen(receiverId: number): Promise<Map<number, number>>;
}
