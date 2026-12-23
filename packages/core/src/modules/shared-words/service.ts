import type { FriendRepository } from "../../ports/friend.repository.js";
import type { SharedWord, SharedWordRepository, WordMeaning, WordToShare } from "../../ports/shared-word.repository.js";
import type { UserRepository } from "../../ports/user.repository.js";
import { type Friend, listFriends } from "../friends/service.js";
import { isEmojiOnly } from "../translate-flow/validate-input.js";
import { type SaveReadyEntryDeps, saveReadyEntry } from "../vocabulary/save-ready-entry.js";
import { dictionaryWordFor, meaningsFor, missingLanguages, type ReaderLanguages } from "./for-learner.js";
import { type TranslateSharedWordDeps, translateSharedWord } from "./translate.js";

/** Plenty for real people; a script cannot flood a friend, nor run up translations without end. */
export const MAX_WORDS_SENT_PER_DAY = 100;
export const HISTORY_PAGE = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

interface FriendsDeps {
  friendRepository: FriendRepository;
}
interface ConversationDeps extends FriendsDeps {
  sharedWordRepository: SharedWordRepository;
  userRepository: Pick<UserRepository, "getSettings">;
}
export type SendWordDeps = ConversationDeps & TranslateSharedWordDeps;

/** A word in the history as one of the two people sees it. */
export interface HistoryWord {
  id: number;
  mine: boolean;
  original: string;
  sourceLang: string;
  emoji: string | null;
  meanings: WordMeaning[];
  /** What Save keeps when it is not the word itself but the same meaning in a language the reader learns. */
  savesAs: string | null;
  reaction: string | null;
  saved: boolean;
  createdAt: string;
}

export interface Conversation {
  friend: Friend;
  /** Newest first. */
  words: HistoryWord[];
  more: boolean;
}

const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" });
/** One emoji, however many code points it takes: a flag, a skin tone, a family. */
export const isReaction = (value: string): boolean => isEmojiOnly(value) && [...graphemes.segment(value)].length === 1;

export async function readerLanguages(
  users: Pick<UserRepository, "getSettings">,
  userId: number,
): Promise<ReaderLanguages> {
  const settings = await users.getSettings(userId);
  return { nativeLang: settings?.nativeLang ?? "en", learningLangs: settings?.learningLangs ?? [] };
}

/** Null when the two are not friends (any more): their history stays closed until they are again. */
export async function findFriend(deps: FriendsDeps, userId: number, friendId: number): Promise<Friend | null> {
  const friends = await listFriends(deps.friendRepository, userId);
  return friends.find((friend) => friend.id === friendId && friend.state === "friend") ?? null;
}

function seenBy(userId: number, reader: ReaderLanguages, word: SharedWord): HistoryWord {
  const kept = dictionaryWordFor(word, reader);
  return {
    id: word.id,
    mine: word.senderId === userId,
    original: word.original,
    sourceLang: word.sourceLang,
    emoji: word.emoji,
    meanings: meaningsFor(word, reader),
    savesAs: kept && kept.text !== word.original ? kept.text : null,
    reaction: word.reaction,
    saved: word.saved,
    createdAt: word.createdAt.toISOString(),
  };
}

export async function openWordHistory(
  deps: ConversationDeps,
  userId: number,
  friendId: number,
  beforeId: number | null,
): Promise<Conversation | null> {
  const friend = await findFriend(deps, userId, friendId);
  if (!friend) return null;
  const [reader, words] = await Promise.all([
    readerLanguages(deps.userRepository, userId),
    deps.sharedWordRepository.history(userId, friendId, beforeId, HISTORY_PAGE + 1),
  ]);
  return {
    friend,
    words: words.slice(0, HISTORY_PAGE).map((word) => seenBy(userId, reader, word)),
    more: words.length > HISTORY_PAGE,
  };
}

async function addMeaningsFor(deps: SendWordDeps, word: SharedWord, reader: ReaderLanguages): Promise<SharedWord> {
  const added = await translateSharedWord(deps, word, missingLanguages(word, reader), word.receiverId);
  if (added.length === 0) return word;
  const translations = [...word.translations, ...added];
  await deps.sharedWordRepository.setTranslations(word.id, translations);
  return { ...word, translations };
}

export type SendWordOutcome =
  | {
      status: "sent";
      word: HistoryWord /** The friend's languages, still on their way. */;
      translated: Promise<void>;
    }
  | { status: "not_friends" }
  | { status: "too_many" };

export async function sendWord(
  deps: SendWordDeps,
  senderId: number,
  friendId: number,
  word: WordToShare,
  now: Date,
): Promise<SendWordOutcome> {
  if (!(await findFriend(deps, senderId, friendId))) return { status: "not_friends" };
  const sent = await deps.sharedWordRepository.send(senderId, friendId, word, {
    since: new Date(now.getTime() - DAY_MS),
    words: MAX_WORDS_SENT_PER_DAY,
  });
  if (!sent) return { status: "too_many" };
  const friendReads = await readerLanguages(deps.userRepository, friendId);
  return {
    status: "sent",
    word: seenBy(senderId, await readerLanguages(deps.userRepository, senderId), sent),
    // The sender does not wait for it. If it fails, saving the word asks again.
    translated: addMeaningsFor(deps, sent, friendReads).then(() => undefined),
  };
}

/** The word when `userId` got it from this friend; null otherwise. */
async function receivedWord(
  deps: ConversationDeps,
  userId: number,
  friendId: number,
  wordId: number,
): Promise<SharedWord | null> {
  const word = await deps.sharedWordRepository.find(wordId);
  if (word?.receiverId !== userId || word.senderId !== friendId) return null;
  return (await findFriend(deps, userId, friendId)) ? word : null;
}

/** One emoji from the person who got the word; null takes it back. */
export async function reactToWord(
  deps: ConversationDeps,
  userId: number,
  friendId: number,
  wordId: number,
  reaction: string | null,
): Promise<boolean> {
  if (!(await receivedWord(deps, userId, friendId, wordId))) return false;
  await deps.sharedWordRepository.setReaction(wordId, reaction);
  return true;
}

export type SaveSharedWordOutcome =
  | { status: "saved"; entryId: number }
  | { status: "not_found" }
  | { status: "not_ready" };

/** Puts a received word into the reader's own dictionary, in the languages they learn. */
export async function saveSharedWord(
  deps: SendWordDeps & SaveReadyEntryDeps,
  user: { id: number; subscriptionPlan: string },
  friendId: number,
  wordId: number,
): Promise<SaveSharedWordOutcome> {
  const received = await receivedWord(deps, user.id, friendId, wordId);
  if (!received) return { status: "not_found" };
  const reader = await readerLanguages(deps.userRepository, user.id);
  const kept = dictionaryWordFor(await addMeaningsFor(deps, received, reader), reader);
  if (!kept) return { status: "not_ready" };
  const entryId = await saveReadyEntry(deps, {
    userId: user.id,
    text: kept.text,
    lang: kept.lang,
    inputType: received.inputType,
    emoji: received.emoji,
    translations: kept.translations,
    plan: user.subscriptionPlan,
  });
  if (entryId === null) return { status: "not_ready" };
  // They may have removed this very word before: pressing Save brings it back.
  await deps.vocabularyRepository.restore(entryId, user.id);
  await deps.sharedWordRepository.setSavedEntry(wordId, entryId);
  return { status: "saved", entryId };
}
