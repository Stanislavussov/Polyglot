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

export type WordPair = Pick<SharedWord, "senderId" | "receiverId">;

export interface SharedWordRepository {
  /** Null when the sender has already sent `limit.words` since `limit.since`. */
  send(
    senderId: number,
    receiverId: number,
    word: WordToShare,
    limit: { since: Date; words: number },
  ): Promise<SharedWord | null>;
  /**
   * The token of the sender's working link with this very word, kept until `expiresAt`; `newToken` is used only when
   * they have none. Null when they have already made `limit.words` links since `limit.since`.
   */
  keepLink(
    senderId: number,
    word: WordToShare,
    newToken: string,
    expiresAt: Date,
    now: Date,
    limit: { since: Date; words: number },
  ): Promise<string | null>;
  /** The word from a link, in the receiver's history once however many times they take it. */
  takeFromLink(linkId: number, senderId: number, receiverId: number, word: WordToShare): Promise<SharedWord>;
  find(id: number): Promise<SharedWord | null>;
  /** Both people's words, newest first, older than `beforeId` when given. */
  history(userId: number, otherId: number, beforeId: number | null, limit: number): Promise<SharedWord[]>;
  /** Whose word it is; null when there is no such word. */
  setTranslations(id: number, translations: WordMeaning[]): Promise<WordPair | null>;
  setReaction(id: number, reaction: string | null): Promise<WordPair | null>;
  setSavedEntry(id: number, entryId: number): Promise<void>;
  markSeen(receiverId: number, senderId: number): Promise<void>;
  /** Words not seen yet, by the friend who sent them. People who are no longer friends are left out. */
  countUnseen(receiverId: number): Promise<Map<number, number>>;
}
