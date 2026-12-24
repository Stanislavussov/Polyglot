import type { LearnerProfile } from "./learner-profile.repository.js";
import type { WordMeaning, WordToShare } from "./shared-word.repository.js";

export interface SharedDictionaryPerson extends LearnerProfile {
  userId: number;
  /** Their own dictionary that shows the shared words; null while they have not said yes. */
  dictionaryId: number | null;
}

export interface CommonDictionary {
  /** The learner's own dictionary, as they call it. */
  id: number;
  name: string;
  icon: string | null;
  /** False while the other person has not answered the invitation. */
  joined: boolean;
}

export interface DictionaryInvitation {
  sharedId: number;
  /** As the admin's dictionary is called now. */
  name: string;
  icon: string | null;
  words: number;
  admin: LearnerProfile;
}

/**
 * "counted": new here and added while friends were in the dictionary, so it makes the member's day. "kept": it is in,
 * but was known already or nobody else is there. "full": no room.
 */
export type PublishOutcome = "counted" | "kept" | "full";

export interface WordAddition {
  userId: number;
  /** YYYY-MM-DD on the member's own calendar. */
  day: string;
  removedAt: Date | null;
}

export interface SharedDictionaryWord extends WordToShare {
  id: number;
}

/**
 * A shared dictionary joins the members' own dictionaries: each member keeps every word as an entry of their own, so
 * reviews, search and the bot need to know nothing about sharing.
 */
export interface SharedDictionaryRepository {
  /** The shared dictionary this personal one belongs to. */
  findByDictionary(dictionaryId: number): Promise<number | null>;
  /** Which of the learner's own dictionaries are shared, each with the reward step its members reached together. */
  dictionariesOf(userId: number): Promise<Map<number, number>>;
  /** The learner's dictionaries that the other person has joined or is invited to. */
  inCommon(userId: number, otherId: number): Promise<CommonDictionary[]>;
  /** Makes the learner's dictionary the first of a shared one; called again, it returns the same one. */
  start(userId: number, dictionaryId: number): Promise<number>;
  /** Members in the order they joined, then the invited; people whose account is switched off are left out. */
  people(sharedId: number): Promise<SharedDictionaryPerson[]>;
  /** False when `maxPeople` are in it or invited already. */
  invite(sharedId: number, userId: number, maxPeople: number): Promise<boolean>;
  invitations(userId: number): Promise<DictionaryInvitation[]>;
  /** False when there is no invitation (any more). */
  join(sharedId: number, userId: number, dictionaryId: number): Promise<boolean>;
  /** Ends a membership or an invitation. The person's own dictionary and its words stay. */
  removePerson(sharedId: number, userId: number): Promise<void>;

  /** Live entries in the members' dictionaries that the shared one does not know yet. */
  unpublished(sharedId: number): Promise<{ userId: number; entryId: number }[]>;
  /** A word somebody else added is only tied to this entry. `day` is today on this member's calendar. */
  publish(
    sharedId: number,
    userId: number,
    entryId: number,
    word: WordToShare,
    limits: { maxWords: number; day: string },
  ): Promise<PublishOutcome>;
  /** Words this member has not received. One they removed for themselves counts as received. */
  undelivered(sharedId: number, userId: number): Promise<SharedDictionaryWord[]>;
  setTranslations(wordId: number, translations: WordMeaning[]): Promise<void>;
  deliver(wordId: number, userId: number, dictionaryId: number, entryId: number): Promise<void>;
  /** Words added by one learner in all their shared dictionaries, or by everybody in one. */
  additions(of: { userId: number } | { sharedId: number }): Promise<WordAddition[]>;
  /** The members reached this step together. A lower one than before changes nothing. Answers the highest so far. */
  reachTeamDays(sharedId: number, days: number): Promise<number>;
  /** Takes the word behind this member's entry out of every member's shared dictionary; the entries stay theirs. */
  removeWord(sharedId: number, userId: number, entryId: number): Promise<void>;
}
