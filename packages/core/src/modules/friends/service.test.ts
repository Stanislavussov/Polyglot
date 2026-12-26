import { beforeEach, describe, expect, it } from "vitest";
import type { FriendRepository, Friendship } from "../../ports/friend.repository.js";
import { checkNickname, DEFAULT_MONSTER } from "../learner-profile/rules.js";
import {
  acceptInvite,
  answerFriend,
  askFriend,
  INVITE_DAYS,
  listFriends,
  MAX_UNANSWERED_REQUESTS,
  openInvite,
  removeFriend,
  shareInvite,
} from "./service.js";

const [ANN, BOB] = [1, 2];
const NOW = new Date("2027-01-01T00:00:00Z");
const later = (days: number) => new Date(NOW.getTime() + days * 86_400_000);

function memoryFriends(names: Record<number, string>): FriendRepository {
  const pairs = new Map<string, Friendship>();
  const invites = new Map<number, { token: string; expiresAt: Date }>();
  const pair = (a: number, b: number) => [Math.min(a, b), Math.max(a, b)].join("-");
  const profile = (id: number) => ({ userId: id, nickname: names[id] ?? "", monster: DEFAULT_MONSTER });
  const list: FriendRepository["list"] = async (userId) =>
    [...pairs].flatMap(([key, friendship]) => {
      const ids = key.split("-").map(Number);
      const other = ids.find((id) => id !== userId);
      return ids.includes(userId) && other !== undefined ? [{ ...profile(other), ...friendship }] : [];
    });
  return {
    list,
    countIncoming: async (userId) =>
      (await list(userId)).filter((r) => r.status === "waiting" && r.requestedBy !== userId).length,
    findByNickname: async (key) => {
      const found = Object.entries(names).find(([, name]) => {
        const check = checkNickname(name);
        return check.ok && check.key === key;
      });
      return found ? Number(found[0]) : null;
    },
    change: async (userId, otherId, decide) => {
      const unanswered = (await list(userId)).filter(
        (r) => r.requestedBy === userId && (r.status === "waiting" || r.status === "declined"),
      ).length;
      const next = decide(pairs.get(pair(userId, otherId)) ?? null, unanswered);
      if (next) pairs.set(pair(userId, otherId), next);
      else pairs.delete(pair(userId, otherId));
    },
    keepInvite: async (userId, newToken, expiresAt, now) => {
      const kept = invites.get(userId);
      const token = kept && kept.expiresAt > now ? kept.token : newToken;
      invites.set(userId, { token, expiresAt });
      return token;
    },
    findInviter: async (token, now) => {
      const found = [...invites].find(([, invite]) => invite.token === token && invite.expiresAt > now);
      return found ? { ...profile(found[0]), wordLink: null, climb: false } : null;
    },
    dropInvites: async (userId) => void invites.delete(userId),
  };
}

describe("friends", () => {
  let friends: FriendRepository;
  const state = async (userId: number) => (await listFriends(friends, userId)).map((friend) => friend.state);

  beforeEach(() => {
    friends = memoryFriends({ [ANN]: "Brave Crab", [BOB]: "Бодрый Краб" });
  });

  it("finds a person whatever the letter case and spaces, and waits for their yes", async () => {
    expect(await askFriend(friends, ANN, " бодрыйКРАБ ")).toBe("asked");
    expect(await state(ANN)).toEqual(["outgoing"]);
    expect(await state(BOB)).toEqual(["incoming"]);
    expect(await answerFriend(friends, BOB, ANN, true)).toBe(true);
    expect([await state(ANN), await state(BOB)]).toEqual([["friend"], ["friend"]]);
    expect(await askFriend(friends, ANN, "Бодрый Краб")).toBe("already");
  });

  it("does not let the sender say yes for the other person", async () => {
    await askFriend(friends, ANN, "Бодрый Краб");
    expect(await answerFriend(friends, ANN, BOB, true)).toBe(false);
    expect(await state(ANN)).toEqual(["outgoing"]);
  });

  it("makes friends at once when both asked", async () => {
    await askFriend(friends, ANN, "Бодрый Краб");
    expect(await askFriend(friends, BOB, "brave crab")).toBe("friends");
    expect(await state(ANN)).toEqual(["friend"]);
  });

  it("names nobody for an unknown or impossible name, and refuses oneself", async () => {
    expect(await askFriend(friends, ANN, "Nobody")).toBe("unknown");
    expect(await askFriend(friends, ANN, "!")).toBe("unknown");
    expect(await askFriend(friends, ANN, "BRAVE CRAB")).toBe("self");
  });

  it("keeps a no quiet, and a sender cannot get round it by asking again", async () => {
    await askFriend(friends, ANN, "Бодрый Краб");
    await answerFriend(friends, BOB, ANN, false);
    expect([await state(ANN), await state(BOB)]).toEqual([["outgoing"], []]);
    await removeFriend(friends, ANN, BOB);
    expect(await state(ANN)).toEqual([]);
    expect(await askFriend(friends, ANN, "Бодрый Краб")).toBe("asked");
    expect([await state(ANN), await state(BOB)]).toEqual([["outgoing"], []]);
    // The one who declined can still change their mind.
    expect(await askFriend(friends, BOB, "Brave Crab")).toBe("friends");
  });

  it("does not make friends with someone who took their request back", async () => {
    await askFriend(friends, ANN, "Бодрый Краб");
    await answerFriend(friends, BOB, ANN, false);
    await removeFriend(friends, ANN, BOB);
    expect(await askFriend(friends, BOB, "Brave Crab")).toBe("asked");
    expect(await state(ANN)).toEqual(["incoming"]);
  });

  it("stops a learner who asks everyone", async () => {
    const crowd = Object.fromEntries(
      Array.from({ length: MAX_UNANSWERED_REQUESTS + 1 }, (_, i) => [i + 10, `mo${i}x`]),
    );
    friends = memoryFriends({ [ANN]: "Brave Crab", ...crowd });
    const outcomes = [];
    for (const name of Object.values(crowd)) outcomes.push(await askFriend(friends, ANN, name));
    expect(outcomes.filter((outcome) => outcome === "asked")).toHaveLength(MAX_UNANSWERED_REQUESTS);
    expect(outcomes.at(-1)).toBe("too_many");
  });

  it("makes friends through a link without another yes", async () => {
    const token = await shareInvite(friends, ANN, "first", NOW);
    expect(await openInvite(friends, BOB, token, NOW)).toMatchObject({
      status: "open",
      inviter: { nickname: "Brave Crab" },
    });
    expect(await state(BOB)).toEqual([]);
    expect((await acceptInvite(friends, BOB, token, NOW)).status).toBe("friends");
    expect(await state(ANN)).toEqual(["friend"]);
    expect((await openInvite(friends, BOB, token, NOW)).status).toBe("friends");
    expect((await acceptInvite(friends, ANN, token, NOW)).status).toBe("own");
  });

  it("keeps one link while it works and gives a new one after it expires", async () => {
    expect(await shareInvite(friends, ANN, "first", NOW)).toBe("first");
    expect(await shareInvite(friends, ANN, "second", later(INVITE_DAYS - 1))).toBe("first");
    // Taken again, so it lives on from that day.
    expect((await openInvite(friends, BOB, "first", later(INVITE_DAYS + 1))).status).toBe("open");
    expect((await acceptInvite(friends, BOB, "first", later(3 * INVITE_DAYS))).status).toBe("expired");
    expect(await shareInvite(friends, ANN, "third", later(3 * INVITE_DAYS))).toBe("third");
  });

  it("does not let a removed friend back in through the old link", async () => {
    const token = await shareInvite(friends, ANN, "first", NOW);
    await acceptInvite(friends, BOB, token, NOW);
    await removeFriend(friends, ANN, BOB);
    expect([await state(ANN), await state(BOB)]).toEqual([[], []]);
    expect((await acceptInvite(friends, BOB, token, NOW)).status).toBe("expired");
  });
});
