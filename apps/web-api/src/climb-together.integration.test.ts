/**
 * The Ascent with a friend, through the real routes against Postgres:
 * - nobody sees where a friend stands until both have said yes; the ask is counted on the menu and pushed to an open page;
 * - a no is not announced; ending the friendship ends the climb, and becoming friends anew does not bring it back;
 * - a link is its owner's yes and the guest's tap the other one; the address of a plain invite made to look like such a
 *   link is only an invite, and so is the link for someone who does not have the Ascent;
 * - only a friend who has the Ascent is offered and can be asked.
 */
import { friendRepository, momentumRepository, userRepository } from "@polyglot/adapter-db";
import type { Companion } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { createWebHarness } from "./test-helpers/web-harness.js";

type Web = Awaited<ReturnType<typeof createWebHarness>>;

async function signIn(web: Web, audience: "tester" | "product" = "tester") {
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId, { nativeLang: "ru", learningLangs: ["en"] });
  await userRepository.updateAudienceGroup(userId, audience);
  const { cookie } = await web.login(telegramId);
  const call = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: unknown) =>
    web.call(cookie, method, url, payload);
  await call("GET", "/api/me");
  return {
    userId,
    call,
    seen: async () =>
      ((await call("GET", "/api/path/together")).body as { companions: Companion[] }).companions.map(
        ({ id, state, climb }) => ({ id, state, climb }),
      ),
    asks: async () => ((await call("GET", "/api/friends/counts")).body as { climbAsks: number }).climbAsks,
    toAsk: async () =>
      ((await call("GET", "/api/path/together/friends")).body as { friends: { id: number }[] }).friends.map(
        ({ id }) => id,
      ),
  };
}

const befriend = (a: number, b: number) => friendRepository.change(a, b, () => ({ requestedBy: a, status: "friends" }));

describe("climbing with a friend", () => {
  it("shows the two to each other only after both have said yes", async () => {
    const web = await createWebHarness();
    const [ann, bob] = [await signIn(web), await signIn(web)];
    expect((await ann.call("PUT", `/api/path/together/${bob.userId}`, { yes: true })).status).toBe(404);
    await befriend(ann.userId, bob.userId);
    await bob.call("POST", "/api/path/level", { lang: "en", answers: "new" });
    await bob.call("PUT", "/api/path", { lang: "en", skill: { id: "A1.1.1", done: true } });
    const occurredAt = new Date(Date.now() - 1000);
    await momentumRepository.recordEvent({ userId: bob.userId, kind: "review", weight: 1, occurredAt, dedupeKey: "t" });

    const stamp = web.services.friendNews.stampOf(bob.userId);
    expect(await ann.toAsk()).toEqual([bob.userId]);
    await ann.call("PUT", `/api/path/together/${bob.userId}`, { yes: true });
    expect(await ann.seen()).toEqual([{ id: bob.userId, state: "asked", climb: null }]);
    expect(await ann.toAsk()).toEqual([]);
    expect(web.services.friendNews.stampOf(bob.userId)).not.toBe(stamp);
    expect([await ann.asks(), await bob.asks()]).toEqual([0, 1]);

    await bob.call("PUT", `/api/path/together/${ann.userId}`, { yes: true });
    expect(await bob.asks()).toBe(0);
    expect(await ann.seen()).toMatchObject([
      { state: "together", climb: { studiedToday: true, places: [{ lang: "en", level: "A1", stepsDone: 1 }] } },
    ]);
    expect(await bob.seen()).toMatchObject([{ state: "together", climb: { studiedToday: false, places: [] } }]);

    await ann.call("DELETE", `/api/friends/${bob.userId}`);
    expect([await ann.seen(), await bob.seen()]).toEqual([[], []]);
    await befriend(ann.userId, bob.userId);
    expect([await ann.seen(), await bob.seen()]).toEqual([[], []]);
  });

  it("keeps a no quiet, and lets either go on alone", async () => {
    const web = await createWebHarness();
    const [ann, bob] = [await signIn(web), await signIn(web)];
    await befriend(ann.userId, bob.userId);
    await ann.call("PUT", `/api/path/together/${bob.userId}`, { yes: true });
    const stamp = web.services.friendNews.stampOf(ann.userId);
    await bob.call("PUT", `/api/path/together/${ann.userId}`, { yes: false });
    expect(web.services.friendNews.stampOf(ann.userId)).toBe(stamp);
    expect(await ann.seen()).toMatchObject([{ state: "asked", climb: null }]);
    expect([await bob.seen(), await bob.asks()]).toEqual([[], 0]);

    await bob.call("PUT", `/api/path/together/${ann.userId}`, { yes: true });
    expect(await ann.seen()).toMatchObject([{ state: "together" }]);
    await ann.call("DELETE", `/api/path/together/${bob.userId}`);
    expect([await ann.seen(), await bob.seen()]).toEqual([[], []]);
  });

  it("goes by a link that its owner made for it", async () => {
    const web = await createWebHarness();
    const [ann, bob, eve, guest] = [
      await signIn(web),
      await signIn(web),
      await signIn(web),
      await signIn(web, "product"),
    ];
    const token = async (url: string) => ((await ann.call("POST", url)).body as { token: string }).token;
    const forged = `c.${await token("/api/friends/invite")}`;
    expect((await eve.call("POST", "/api/friends/invite/accept", { token: forged })).body).toMatchObject({
      status: "friends",
      climb: false,
    });
    expect(await ann.seen()).toEqual([]);

    const link = await token("/api/path/together/link");
    expect(link).toBe(forged);
    // Taking the plain link again does not undo it.
    await token("/api/friends/invite");
    expect((await bob.call("POST", "/api/friends/invite/open", { token: link })).body).toMatchObject({
      status: "open",
      climb: true,
    });
    expect(await ann.seen()).toEqual([]);
    expect((await bob.call("POST", "/api/friends/invite/accept", { token: link })).body).toMatchObject({
      climbs: true,
    });
    expect(await ann.seen()).toMatchObject([{ id: bob.userId, state: "together" }]);

    for (const step of ["open", "accept"]) {
      expect((await guest.call("POST", `/api/friends/invite/${step}`, { token: link })).body).toMatchObject({
        climb: false,
      });
    }
    expect(await ann.toAsk()).toEqual([eve.userId]);
    expect((await ann.call("PUT", `/api/path/together/${guest.userId}`, { yes: true })).status).toBe(404);
    expect((await guest.call("GET", "/api/path/together")).status).toBe(403);
  });
});
