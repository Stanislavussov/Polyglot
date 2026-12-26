/**
 * @business An admin makes a test user in the admin panel; the bot writes a one-time link to them; whoever presses
 * "Sign in" behind it, on any device, is a brand-new learner. The link opens nothing else and works once.
 */
import { getDb, testAccountRepository, userRepository } from "@polyglot/adapter-db";
import type { BotSignal } from "@polyglot/core";
import Fastify from "fastify";
import { describe, expect, it, vi } from "vitest";
import { testAccountRoutes } from "../../admin-api/src/routes/test-accounts.js";
import { deliverTestAccountLinks } from "../../bot/src/test-accounts/test-account-link.wiring.js";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { createWebHarness, WEB_ORIGIN } from "./test-helpers/web-harness.js";

interface Item {
  id: number;
  plan: string;
  onboarded: boolean;
  owner: { id: number };
  link: { url: string } | null;
}

async function arrange({ panelRole = "superadmin" } = {}) {
  vi.stubEnv("WEB_APP_ORIGIN", `${WEB_ORIGIN}/`);
  const web = await createWebHarness();
  const telegramId = uniqueTelegramId();
  const ownerId = await arrangeOnboardedTranslator(telegramId);
  await userRepository.updateAudienceGroup(ownerId, "admin");

  const signals: BotSignal[] = [];
  const panel = Fastify();
  panel.addHook("onRequest", async (request) => {
    request.adminUser = { adminId: 1, email: "admin@example.com", role: panelRole };
  });
  await panel.register(testAccountRoutes, { signals: { send: (signal) => signals.push(signal) } });

  const ask = async (method: "GET" | "POST" | "DELETE", url: string, payload?: object) => {
    const res = await panel.inject({ method, url, ...(payload && { payload }) });
    // Other tests' accounts are in the same list.
    const items = ((res.json() as { items?: Item[] }).items ?? []).filter(({ owner }) => owner.id === ownerId);
    return { status: res.statusCode, items };
  };
  const create = async (plan?: string) => {
    const { items } = await ask("POST", "/test-accounts", { ownerId, plan });
    const [item] = items;
    if (!item?.link) throw new Error("no link");
    return { id: item.id, url: item.link.url, token: item.link.url.split("#")[1] ?? "" };
  };
  const open = async (token: string, cookie = "") => {
    const res = await web.app.inject({
      method: "POST",
      url: "/api/auth/test-link",
      headers: { origin: WEB_ORIGIN, cookie },
      payload: { token },
    });
    return {
      status: res.statusCode,
      body: res.json() as { id: number; leaves: string },
      cookie: String(res.headers["set-cookie"] ?? "").split(";")[0] ?? "",
    };
  };
  const sendMessage = vi.fn().mockResolvedValue({ message_id: 1 });
  const deliver = () =>
    deliverTestAccountLinks({ services: web.services, api: { sendMessage }, webAppOrigin: WEB_ORIGIN });
  const told = () => sendMessage.mock.calls.filter(([chat]) => chat === telegramId).map(([, text]) => String(text));
  return { web, telegramId, ownerId, signals, ask, create, open, deliver, told, sendMessage };
}

describe("a test user from the admin panel", () => {
  it("comes to the admin's Telegram as a link that opens a new learner once", async () => {
    const { web, signals, create, open, deliver, told, ask } = await arrange();

    const made = await create();
    expect(made.url).toBe(`${WEB_ORIGIN}/test/#${made.token}`);
    expect(signals).toEqual(["test-account-link"]);

    await deliver();
    await deliver();
    expect(told()).toEqual([expect.stringContaining(made.url)]);

    const entered = await open(made.token);
    expect(entered.body).toEqual({ id: made.id, leaves: "other" });
    expect((await web.call(entered.cookie, "GET", "/api/me")).body).toMatchObject({
      id: made.id,
      onboarded: false,
      plan: "free",
      // No admin was signed in here, so there is no way back to one.
      testAccount: false,
    });
    expect((await web.call(entered.cookie, "POST", "/api/test-accounts/leave")).status).toBe(403);

    expect((await open(made.token)).status).toBe(404);
    expect((await ask("GET", "/test-accounts")).items).toMatchObject([{ id: made.id, link: null }]);
  });

  const onboard = async (web: Awaited<ReturnType<typeof arrange>>["web"], cookie: string, id: number) => {
    await userRepository.updateSettings(id, { interfaceLang: "ru", nativeLang: "ru", learningLangs: ["en"] });
    // Where a newcomer is given the trial week.
    expect((await web.call(cookie, "POST", "/api/onboarding/step", { step: "demo" })).status).toBe(204);
    return (await web.call(cookie, "POST", "/api/onboarding/complete", {})).body;
  };

  it.each(["free", "plus", "pro"])("is on the chosen plan %s from the first page and stays on it", async (plan) => {
    const { web, create, open, ask } = await arrange();
    const made = await create(plan);
    expect((await ask("GET", "/test-accounts")).items).toMatchObject([{ id: made.id, plan }]);

    const { cookie } = await open(made.token);
    expect((await web.call(cookie, "GET", "/api/me")).body).toMatchObject({ plan, onboarded: false });

    expect(await onboard(web, cookie, made.id)).toEqual({ trial: null, offer: null });
    expect((await web.call(cookie, "GET", "/api/me")).body).toMatchObject({ plan, onboarded: true });
    expect((await web.call(cookie, "GET", "/api/plan")).body).toMatchObject({
      current: { name: plan, trial: false, renews: null, periodEnd: plan === "free" ? null : expect.any(String) },
    });
  });

  it("gets the trial week like any newcomer when no plan was chosen", async () => {
    const { web, create, open } = await arrange();
    const made = await create();
    const { cookie } = await open(made.token);
    expect(await onboard(web, cookie, made.id)).toMatchObject({ trial: { days: 7 } });
    expect((await web.call(cookie, "GET", "/api/plan")).body).toMatchObject({ current: { name: "pro", trial: true } });
  });

  it("is not made on a plan that does not exist", async () => {
    const { ask, ownerId } = await arrange();
    expect((await ask("POST", "/test-accounts", { ownerId, plan: "no-such-plan" })).status).toBe(400);
    expect(await testAccountRepository.listForOwner(ownerId)).toEqual([]);
  });

  it("lets an admin signed in here return, also after going from one test user to another", async () => {
    const { web, telegramId, ownerId, create, open } = await arrange();
    const { cookie } = await web.login(telegramId);
    const [first, second] = [await create(), await create()];

    const inFirst = await open(first.token, cookie);
    expect(inFirst.body.leaves).toBe("admin");
    const inSecond = await open(second.token, inFirst.cookie);
    expect(inSecond.body).toEqual({ id: second.id, leaves: "test" });

    const back = await web.app.inject({
      method: "POST",
      url: "/api/test-accounts/leave",
      headers: { origin: WEB_ORIGIN, cookie: inSecond.cookie },
    });
    expect(back.json()).toEqual({ id: ownerId });
  });

  it("does not give a learner signed in here a way into an admin's account", async () => {
    const { web, create, open } = await arrange();
    const learner = uniqueTelegramId();
    await arrangeOnboardedTranslator(learner);
    const { cookie } = await web.login(learner);
    const entered = await open((await create()).token, cookie);
    expect(entered.body.leaves).toBe("other");
    expect((await web.call(entered.cookie, "POST", "/api/test-accounts/leave")).status).toBe(403);
  });

  it("closes the old link when a new one is made, and any link after an hour", async () => {
    const { create, open, ask, deliver, told } = await arrange();
    const made = await create();
    const [item] = (await ask("POST", `/test-accounts/${made.id}/link`)).items;
    expect((await open(made.token)).status).toBe(404);

    const token = item?.link?.url.split("#")[1] ?? "";
    await getDb()
      .$client`update test_accounts set link_expires_at = now() - interval '1 minute' where user_id = ${made.id}`;
    expect((await open(token)).status).toBe(404);
    await deliver();
    expect(told()).toEqual([]);
  });

  it("keeps the link in the panel when the bot is blocked", async () => {
    const { create, open, deliver, sendMessage } = await arrange();
    const made = await create();
    sendMessage.mockRejectedValue(new Error("403: bot was blocked by the user"));
    await deliver();
    expect((await open(made.token)).status).toBe(200);
  });

  it("deletes a test user and never a real one or one with a payment", async () => {
    const { create, ask, ownerId } = await arrange();
    const [plain, paid] = [await create(), await create()];
    await getDb().$client`insert into payments (user_id, plan, provider, charge_id, amount_minor, currency, status)
      values (${paid.id}, 'free', 'test', ${`charge-${paid.id}`}, 100, 'EUR', 'paid')`;

    expect((await ask("DELETE", `/test-accounts/${plain.id}`)).items.map(({ id }) => id)).toEqual([paid.id]);
    expect(await userRepository.findById(plain.id)).toBeNull();
    expect((await ask("DELETE", `/test-accounts/${paid.id}`)).status).toBe(409);
    expect((await ask("DELETE", `/test-accounts/${ownerId}`)).status).toBe(404);
    expect((await ask("POST", `/test-accounts/${ownerId}/link`)).status).toBe(404);
    expect(await userRepository.findById(ownerId)).not.toBeNull();
  });

  it("belongs only to an admin of the site, and is made only by a superadmin", async () => {
    const { ask } = await arrange();
    const learner = await arrangeOnboardedTranslator(uniqueTelegramId());
    expect((await ask("POST", "/test-accounts", { ownerId: learner })).status).toBe(400);
    expect(await testAccountRepository.listForOwner(learner)).toEqual([]);

    const viewer = await arrange({ panelRole: "viewer" });
    expect((await viewer.ask("GET", "/test-accounts")).status).toBe(403);
    expect((await viewer.ask("POST", "/test-accounts", { ownerId: viewer.ownerId })).status).toBe(403);
  });
});
