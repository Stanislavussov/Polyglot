import type { FriendRepository, Friendship, Inviter } from "../../ports/friend.repository.js";
import type { LearnerProfile } from "../../ports/learner-profile.repository.js";
import { checkNickname } from "../learner-profile/rules.js";

/** Requests one learner may have without a yes: enough for a class, too few to write to everyone. */
export const MAX_UNANSWERED_REQUESTS = 30;
export const INVITE_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface Friend extends LearnerProfile {
  id: number;
  /** "incoming" waits for this learner, "outgoing" for the other person. */
  state: "friend" | "incoming" | "outgoing";
}

export type AskOutcome = "asked" | "friends" | "already" | "unknown" | "self" | "too_many";
export type InviteAnswer = { status: "open" | "friends" | "own"; inviter: Inviter } | { status: "expired" };

const befriended = (requestedBy: number): Friendship => ({ requestedBy, status: "friends" });

/** What one of the two people sees of it; null = nothing. */
export function friendStateFor(userId: number, friendship: Friendship | null): Friend["state"] | null {
  if (!friendship) return null;
  const { requestedBy, status } = friendship;
  if (status === "friends") return "friend";
  const mine = requestedBy === userId;
  // The sender of a declined request sees it still waiting: a "no" is not announced.
  if (mine && status !== "withdrawn") return "outgoing";
  return !mine && status === "waiting" ? "incoming" : null;
}

export async function listFriends(friends: FriendRepository, userId: number): Promise<Friend[]> {
  return (await friends.list(userId)).flatMap(({ userId: id, nickname, monster, ...friendship }): Friend[] => {
    const state = friendStateFor(userId, friendship);
    return state ? [{ id, nickname, monster, state }] : [];
  });
}

export interface FriendsDeps {
  friendRepository: FriendRepository;
}

/** Null when the two are not friends (any more). */
export async function findFriend(deps: FriendsDeps, userId: number, friendId: number): Promise<Friend | null> {
  const friends = await listFriends(deps.friendRepository, userId);
  return friends.find((friend) => friend.id === friendId && friend.state === "friend") ?? null;
}

export async function askFriend(friends: FriendRepository, userId: number, nickname: string): Promise<AskOutcome> {
  const check = checkNickname(nickname);
  const otherId = check.ok ? await friends.findByNickname(check.key) : null;
  if (otherId === null) return "unknown";
  if (otherId === userId) return "self";

  let outcome: AskOutcome = "asked";
  await friends.change(userId, otherId, (current, unanswered) => {
    if (current?.status === "friends") {
      outcome = "already";
      return current;
    }
    // Both want it: they asked, or this learner declined them before and has changed their mind.
    if (current && current.requestedBy === otherId && current.status !== "withdrawn") {
      outcome = "friends";
      return befriended(otherId);
    }
    const mine = current?.requestedBy === userId ? current : null;
    if (mine && mine.status !== "withdrawn") return mine;
    if (unanswered >= MAX_UNANSWERED_REQUESTS) {
      outcome = "too_many";
      return current;
    }
    return { requestedBy: userId, status: mine ? "declined" : "waiting" };
  });
  return outcome;
}

/** False when there is no request to answer: it was taken back, or answered in another tab. */
export async function answerFriend(
  friends: FriendRepository,
  userId: number,
  otherId: number,
  accept: boolean,
): Promise<boolean> {
  let answered = false;
  await friends.change(userId, otherId, (current) => {
    if (current?.status !== "waiting" || current.requestedBy !== otherId) return current;
    answered = true;
    return { requestedBy: otherId, status: accept ? "friends" : "declined" };
  });
  return answered;
}

/** Ends a friendship, or takes the learner's own request back. */
export async function removeFriend(friends: FriendRepository, userId: number, otherId: number): Promise<void> {
  let ended = false;
  await friends.change(userId, otherId, (current) => {
    if (current?.status === "friends") {
      ended = true;
      return null;
    }
    if (current?.requestedBy !== userId) return current;
    return current.status === "waiting" ? null : { requestedBy: userId, status: "withdrawn" };
  });
  // Otherwise the removed person returns through the link they already have.
  if (ended) await friends.dropInvites(userId);
}

/** One link per learner, for any number of friends; each time they take it, it lives {@link INVITE_DAYS} more days. */
export function shareInvite(
  friends: FriendRepository,
  userId: number,
  newToken: string,
  now: Date,
  climb = false,
): Promise<string> {
  return friends.keepInvite(userId, newToken, new Date(now.getTime() + INVITE_DAYS * DAY_MS), now, climb);
}

export async function openInvite(
  friends: FriendRepository,
  userId: number,
  token: string,
  now: Date,
): Promise<InviteAnswer> {
  const inviter = await friends.findInviter(token, now);
  if (!inviter) return { status: "expired" };
  if (inviter.userId === userId) return { status: "own", inviter };
  const known = (await friends.list(userId)).find((record) => record.userId === inviter.userId);
  return { status: known?.status === "friends" ? "friends" : "open", inviter };
}

/** The link is the inviter's yes, so nobody has to confirm after this. */
export async function acceptInvite(
  friends: FriendRepository,
  userId: number,
  token: string,
  now: Date,
): Promise<InviteAnswer> {
  const inviter = await friends.findInviter(token, now);
  if (!inviter) return { status: "expired" };
  if (inviter.userId === userId) return { status: "own", inviter };
  await friends.change(userId, inviter.userId, () => befriended(inviter.userId));
  return { status: "friends", inviter };
}
