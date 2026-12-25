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

/** How long news waits before it is told, when it is too old to tell, and how long one friend's next news waits. */
export interface TellingAges {
  minAgeMs: number;
  maxAgeMs: number;
  quietMs: number;
}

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
  /** Null when nothing changed: no such word, or the same reaction again. */
  setReaction(id: number, reaction: string | null): Promise<WordPair | null>;
  setSavedEntry(id: number, entryId: number): Promise<void>;
  /** The learner has this friend's history open: the friend's words and their reactions are both seen. */
  markSeen(learnerId: number, friendId: number): Promise<void>;
  /** Words not seen yet, by the friend who sent them. People who are no longer friends are left out. */
  countUnseen(receiverId: number): Promise<Map<number, number>>;
  /** Reactions the sender has not seen, by the friend who reacted. People who are no longer friends are left out. */
  countUnseenReactions(senderId: number): Promise<Map<number, number>>;
  /**
   * Who has words they neither saw nor were told of, and from which friend. Left out: a pair told of within `quietMs`
   * and still not opened, and words taken from a link, which their receiver chose themselves.
   */
  untoldPairs(ages: TellingAges): Promise<WordPair[]>;
  /** Marks the unseen words as told, from everybody or from one friend; returns the ones it marked, oldest first. */
  markTold(receiverId: number, senderId?: number): Promise<Pick<SharedWord, "id" | "original" | "emoji">[]>;
  /** Whose words have reactions they neither saw nor were told of; the same quiet as for words. */
  untoldReactionPairs(ages: TellingAges): Promise<WordPair[]>;
  /** Marks the new reactions as told, from everybody or from one friend; returns the ones it marked, oldest word first. */
  markReactionsTold(senderId: number, receiverId?: number): Promise<Pick<SharedWord, "id" | "original" | "reaction">[]>;
}
