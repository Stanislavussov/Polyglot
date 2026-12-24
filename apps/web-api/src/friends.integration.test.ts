/** Friends on the web: ask by nickname, answer, invite by a link; the real routes over the real database. */
import { getDb } from "@polyglot/adapter-db";
import type { Friend } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { createWebHarness } from "./test-helpers/web-harness.js";

async function signIn(web: Awaited<ReturnType<typeof createWebHarness>>) {
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId);
  const { cookie } = await web.login(telegramId);
  const call = async <T>(method: "GET" | "POST" | "DELETE", url: string, payload?: unknown) =>
    (await web.call(cookie, method, url, payload)).body as T;
  const me = await call<{ profile: { nickname: string } }>("GET", "/api/me");
  return {
    userId,
    name: me.profile.nickname,
    call,
    ask: (nickname: string) => call<{ outcome: string }>("POST", "/api/friends", { nickname }),
    friends: async () =>
      (await call<{ items: Friend[] }>("GET", "/api/friends")).items.map(({ id, state }) => ({ id, state })),
    requests: async () => (await call<{ friendRequests: number }>("GET", "/api/me")).friendRequests,
  };
}

describe("friends", () => {
  it("asks by nickname in any letter case and waits for the other person's yes", async () => {
    const web = await createWebHarness();
    const [ann, bob] = [await signIn(web), await signIn(web)];

    expect((await ann.ask(bob.name.toUpperCase())).outcome).toBe("asked");
    expect(await ann.friends()).toEqual([{ id: bob.userId, state: "outgoing" }]);
    expect(await bob.friends()).toEqual([{ id: ann.userId, state: "incoming" }]);
    expect([await ann.requests(), await bob.requests()]).toEqual([0, 1]);

    await bob.call("POST", `/api/friends/${ann.userId}/answer`, { accept: true });
    expect(await ann.friends()).toEqual([{ id: bob.userId, state: "friend" }]);
    expect(await bob.requests()).toBe(0);

    await ann.call("DELETE", `/api/friends/${bob.userId}`);
    expect([await ann.friends(), await bob.friends()]).toEqual([[], []]);
  });

  it("ends as one friendship when two people ask each other at the same moment", async () => {
    const web = await createWebHarness();
    const [ann, bob] = [await signIn(web), await signIn(web)];
    const outcomes = await Promise.all([ann.ask(bob.name), bob.ask(ann.name)]);
    expect(outcomes.map((answer) => answer.outcome).sort()).toEqual(["asked", "friends"]);
    expect(await ann.friends()).toEqual([{ id: bob.userId, state: "friend" }]);
    expect(await bob.friends()).toEqual([{ id: ann.userId, state: "friend" }]);
  });

  it("makes friends through one link, and closes it when a friend is removed", async () => {
    const web = await createWebHarness();
    const [ann, bob, eve] = [await signIn(web), await signIn(web), await signIn(web)];
    const link = () => ann.call<{ token: string }>("POST", "/api/friends/invite");
    const [{ token }, second] = await Promise.all([link(), link()]);
    expect(second.token).toBe(token);

    expect(await bob.call("POST", "/api/friends/invite/open", { token })).toMatchObject({
      status: "open",
      inviter: { nickname: ann.name },
    });
    // Looking at the link makes nobody friends.
    expect(await ann.friends()).toEqual([]);
    for (const guest of [bob, eve]) {
      expect(await guest.call("POST", "/api/friends/invite/accept", { token })).toMatchObject({ status: "friends" });
    }
    expect(await ann.friends()).toHaveLength(2);

    await ann.call("DELETE", `/api/friends/${eve.userId}`);
    expect(await eve.call("POST", "/api/friends/invite/accept", { token })).toEqual({ status: "expired" });
    expect(await ann.friends()).toEqual([{ id: bob.userId, state: "friend" }]);
  });

  it("neither finds nor shows a person whose account is switched off", async () => {
    const web = await createWebHarness();
    const [ann, bob] = [await signIn(web), await signIn(web)];
    await ann.ask(bob.name);
    await getDb().$client`update users set is_active = false where id = ${bob.userId}`;
    expect(await ann.friends()).toEqual([]);
    expect((await ann.ask(bob.name)).outcome).toBe("unknown");
  });
});
