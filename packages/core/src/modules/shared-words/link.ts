import type { Inviter } from "../../ports/friend.repository.js";
import type { LearnerProfile } from "../../ports/learner-profile.repository.js";
import type { SharedWordRepository, WordMeaning, WordToShare } from "../../ports/shared-word.repository.js";
import type { UserRepository } from "../../ports/user.repository.js";
import { acceptInvite, type FriendsDeps, INVITE_DAYS, type InviteAnswer, openInvite } from "../friends/service.js";
import { meaningsFor } from "./for-learner.js";
import { newWordToken } from "./link-token.js";
import { addMeaningsFor, DAY_MS, MAX_WORDS_SENT_PER_DAY, readerLanguages, type SendWordDeps } from "./service.js";

type Users = Pick<UserRepository, "getSettings">;

/** The word a link brings, in the languages of whoever looks at it. */
export interface LinkWord {
  original: string;
  sourceLang: string;
  emoji: string | null;
  meanings: WordMeaning[];
}

/** What a friend's link opens. The inviter's id is told to their friends only. `climb`: it calls to climb together. */
export type LinkAnswer =
  | { status: "open" | "own"; inviter: LearnerProfile; word: LinkWord | null; climb: boolean }
  | { status: "friends"; friendId: number; inviter: LearnerProfile; word: LinkWord | null; climb: boolean }
  | { status: "expired" };

async function seenBy(users: Users, userId: number, word: WordToShare): Promise<LinkWord> {
  const { original, sourceLang, emoji } = word;
  return { original, sourceLang, emoji, meanings: meaningsFor(word, await readerLanguages(users, userId)) };
}

async function answerFor(users: Users, userId: number, invite: InviteAnswer): Promise<LinkAnswer> {
  if (invite.status === "expired") return invite;
  const { nickname, monster, userId: friendId, wordLink, climb }: Inviter = invite.inviter;
  const shown = {
    inviter: { nickname, monster },
    word: wordLink && (await seenBy(users, userId, wordLink.word)),
    climb,
  };
  return invite.status === "friends" ? { status: "friends", friendId, ...shown } : { status: invite.status, ...shown };
}

/** A link that brings this word to people who are not friends yet. Null when the sender has made too many in a day. */
export async function shareWordLink(
  deps: { sharedWordRepository: Pick<SharedWordRepository, "keepLink">; userRepository: Users },
  senderId: number,
  word: WordToShare,
  random: string,
  now: Date,
): Promise<{ token: string; word: LinkWord } | null> {
  const expiresAt = new Date(now.getTime() + INVITE_DAYS * DAY_MS);
  const token = await deps.sharedWordRepository.keepLink(senderId, word, newWordToken(random), expiresAt, now, {
    since: new Date(now.getTime() - DAY_MS),
    words: MAX_WORDS_SENT_PER_DAY,
  });
  return token === null ? null : { token, word: await seenBy(deps.userRepository, senderId, word) };
}

export async function openLink(
  deps: FriendsDeps & { userRepository: Users },
  userId: number,
  token: string,
  now: Date,
): Promise<LinkAnswer> {
  return answerFor(deps.userRepository, userId, await openInvite(deps.friendRepository, userId, token, now));
}

/** Makes the two friends and puts the link's word, if it brings one, into their history. */
export async function takeLink(
  deps: SendWordDeps,
  userId: number,
  token: string,
  now: Date,
): Promise<{ answer: LinkAnswer; taken: { wordId: number; translated: Promise<void> } | null }> {
  const invite = await acceptInvite(deps.friendRepository, userId, token, now);
  const answer = await answerFor(deps.userRepository, userId, invite);
  if (invite.status !== "friends" || !invite.inviter.wordLink) return { answer, taken: null };
  const { id, word } = invite.inviter.wordLink;
  const got = await deps.sharedWordRepository.takeFromLink(id, invite.inviter.userId, userId, word);
  const reads = await readerLanguages(deps.userRepository, userId);
  return {
    answer,
    taken: { wordId: got.id, translated: addMeaningsFor(deps, got, reads).then(() => undefined) },
  };
}
