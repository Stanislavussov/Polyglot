/**
 * Spec — climbing with a friend:
 * 1. Two friends see each other on the climb once both have said yes; until then neither sees where the other stands.
 * 2. A no is not announced, and asking again does not reach whoever said it. They may still ask themselves.
 * 3. Either can go on alone at any time; then nobody sees anybody.
 * 4. Only friends can be asked, and at most five go together.
 * 5. A friend is shown at the level and the steps of each language they learn now.
 */
import { describe, expect, it } from "vitest";
import type { ClimbCompanionRepository } from "../../ports/climb-companion.repository.js";
import { DEFAULT_MONSTER } from "../learner-profile/rules.js";
import {
  type CompanionDeps,
  climbByLink,
  climbWith,
  declineClimb,
  friendsToAsk,
  listCompanions,
  MAX_COMPANIONS,
} from "./service.js";

const NOW = new Date("2026-12-26T10:00:00Z");
const [ANN, BOB, EVE] = [1, 2, 3];

function memoryCompanions(): ClimbCompanionRepository {
  const said = new Map<string, boolean>();
  const get = (a: number, b: number) => said.get(`${a}-${b}`) ?? null;
  const list: ClimbCompanionRepository["list"] = async (userId) => {
    const ids = [...said.keys()].map((key) => key.split("-").map(Number));
    const others = new Set(
      ids.filter((pair) => pair.includes(userId)).flatMap((pair) => pair.filter((id) => id !== userId)),
    );
    return [...others].map((friendId) => ({ friendId, mine: get(userId, friendId), theirs: get(friendId, userId) }));
  };
  return {
    list,
    answer: async (userId, friendId, yes) => void said.set(`${userId}-${friendId}`, yes),
    forget: async (userId, friendId) => {
      said.delete(`${userId}-${friendId}`);
      if (get(friendId, userId)) said.delete(`${friendId}-${userId}`);
    },
    countAsks: async (userId) => (await list(userId)).filter(({ mine, theirs }) => theirs && mine === null).length,
  };
}

/** Everyone is friends with everyone but `strangers`. */
function world(people = [ANN, BOB, EVE], strangers: number[] = []) {
  const climbCompanionRepository = memoryCompanions();
  const deps = {
    climbCompanionRepository,
    friendRepository: {
      list: async (userId: number) =>
        people
          .filter((id) => id !== userId && !strangers.includes(id) && !strangers.includes(userId))
          .map((id) => ({
            userId: id,
            nickname: `n${id}`,
            monster: DEFAULT_MONSTER,
            requestedBy: id,
            status: "friends",
          })),
    },
    placementRepository: { latest: async () => ["en", "fr"].map((lang) => ({ lang, from: "A2", to: "B1" })) },
    learningPathRepository: { list: async () => [{ lang: "en", steps: ["B1.1.1", "A1.1.1"] }] },
    progressRepository: {
      listActivityEvents: async () => [{ kind: "review", occurredAt: new Date(NOW.getTime() - 60_000) }],
    },
    userRepository: { getSettings: async () => ({ timezone: "UTC", learningLangs: ["en"] }) },
  } as unknown as CompanionDeps;
  const seen = async (userId: number) =>
    (await listCompanions(deps, userId, NOW)).map(({ id, state, climb }) => [id, state, climb !== null]);
  return { deps, seen, companions: climbCompanionRepository };
}

describe("two friends", () => {
  it("see each other once both have said yes", async () => {
    const { deps, seen } = world();
    expect(await climbWith(deps, ANN, BOB)).toBe("asked");
    expect(await seen(ANN)).toEqual([[BOB, "asked", false]]);
    expect(await seen(BOB)).toEqual([[ANN, "asks", false]]);
    expect(await climbWith(deps, BOB, ANN)).toBe("together");
    expect(await seen(ANN)).toEqual([[BOB, "together", true]]);
    expect(await seen(BOB)).toEqual([[ANN, "together", true]]);
    expect((await friendsToAsk(deps, ANN)).map(({ id }) => id)).toEqual([EVE]);
  });

  it("are not told of a no, and it holds when asked again", async () => {
    const { deps, seen, companions } = world();
    await climbWith(deps, ANN, BOB);
    await declineClimb(deps, BOB, ANN);
    expect(await seen(ANN)).toEqual([[BOB, "asked", false]]);
    expect(await seen(BOB)).toEqual([]);
    await companions.forget(ANN, BOB);
    await climbWith(deps, ANN, BOB);
    expect(await seen(BOB)).toEqual([]);
    expect((await friendsToAsk(deps, BOB)).map(({ id }) => id)).toContain(ANN);
    expect(await climbWith(deps, BOB, ANN)).toBe("together");
  });

  it("go on alone when one of them wants to", async () => {
    const { deps, seen, companions } = world();
    await climbWith(deps, ANN, BOB);
    await climbWith(deps, BOB, ANN);
    await companions.forget(BOB, ANN);
    expect([await seen(ANN), await seen(BOB)]).toEqual([[], []]);
  });

  it("go together at once by a link", async () => {
    const { deps, seen } = world();
    expect(await climbByLink(deps, BOB, ANN)).toBe("together");
    expect(await seen(ANN)).toEqual([[BOB, "together", true]]);
    expect(await climbByLink(deps, BOB, ANN)).toBe("together");
  });
});

it("reaches friends only, and five at most", async () => {
  expect(await climbWith(world([ANN, BOB], [BOB]).deps, ANN, BOB)).toBe("unknown");
  const friends = Array.from({ length: MAX_COMPANIONS + 1 }, (_, n) => n + 10);
  const { deps } = world([ANN, ...friends]);
  const outcomes = [];
  for (const id of friends) outcomes.push(await climbWith(deps, ANN, id));
  expect(outcomes).toEqual([...Array(MAX_COMPANIONS).fill("asked"), "full"]);
  expect(await climbWith(deps, ANN, 10)).toBe("asked");
  expect(await climbByLink(deps, 15, ANN)).toBe("full");
});

it("shows a friend at the level and the steps of what they learn now", async () => {
  const { deps } = world();
  await climbByLink(deps, BOB, ANN);
  const [bob] = await listCompanions(deps, ANN, NOW);
  expect(bob?.climb).toMatchObject({ studiedToday: true, places: [{ lang: "en", level: "B1", stepsDone: 1 }] });
  expect(bob?.climb?.places[0]?.steps).toBeGreaterThan(5);
});
