/**
 * @business An admin opens a throwaway learner to walk the product as a newcomer, returns to their own
 * account in one tap, opens it again or deletes it. Nobody else can, and a test account opens no other.
 */
import { getDb, testAccountRepository, userRepository } from "@polyglot/adapter-db";
import { removeOldTestAccounts } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { createWebHarness, WEB_ORIGIN } from "./test-helpers/web-harness.js";

async function arrange(role: "admin" | "tester" | "product" = "admin") {
  const web = await createWebHarness();
  const telegramId = uniqueTelegramId();
  const adminId = await arrangeOnboardedTranslator(telegramId);
  await userRepository.updateAudienceGroup(adminId, role);
  const { cookie } = await web.login(telegramId);
  const post = async (session: string, url: string) => {
    const res = await web.app.inject({ method: "POST", url, headers: { cookie: session, origin: WEB_ORIGIN } });
    return {
      status: res.statusCode,
      id: (res.json() as { id: number }).id,
      cookie: String(res.headers["set-cookie"] ?? "").split(";")[0] ?? "",
    };
  };
  return { web, adminId, cookie, post };
}

describe("test accounts", () => {
  it("opens an empty learner, returns to the admin, opens the same one again and deletes it", async () => {
    const { web, adminId, cookie, post } = await arrange();
    expect((await web.call(cookie, "GET", "/api/me")).body).toMatchObject({
      testAccount: false,
      features: { testAccounts: true },
      adminPanelUrl: "https://admin.example",
    });

    const test = await post(cookie, "/api/test-accounts");
    expect((await web.call(test.cookie, "GET", "/api/me")).body).toMatchObject({
      id: test.id,
      onboarded: false,
      plan: "free",
      testAccount: true,
      features: { testAccounts: false },
      adminPanelUrl: null,
    });

    const back = await post(test.cookie, "/api/test-accounts/leave");
    expect((await web.call(back.cookie, "GET", "/api/me")).body).toMatchObject({ id: adminId, testAccount: false });
    expect((await post(back.cookie, `/api/test-accounts/${test.id}/open`)).id).toBe(test.id);
    expect((await web.call(back.cookie, "GET", "/api/test-accounts")).body).toMatchObject({
      items: [{ id: test.id, onboarded: false }],
    });

    expect((await web.call(back.cookie, "DELETE", `/api/test-accounts/${test.id}`)).status).toBe(204);
    expect(await userRepository.findById(test.id)).toBeNull();
    expect((await web.call(test.cookie, "GET", "/api/me")).status).toBe(401);
  });

  it("shows what testers try out, the Path too, with the limits of a free learner", async () => {
    const { web, cookie, post } = await arrange();
    const test = await post(cookie, "/api/test-accounts");
    await userRepository.updateSettings(test.id, { interfaceLang: "ru", nativeLang: "ru", learningLangs: ["en"] });
    expect((await web.call(test.cookie, "GET", "/api/me")).body).toMatchObject({
      plan: "free",
      access: { path: "ok", lesson: "ok", talk: "off", mentor: "locked" },
    });
    expect((await web.call(test.cookie, "GET", "/api/path")).status).toBe(200);
  });

  it.each(["tester", "product"] as const)("is closed to a %s", async (role) => {
    const { web, cookie, post } = await arrange(role);
    expect((await post(cookie, "/api/test-accounts")).status).toBe(403);
    expect((await web.call(cookie, "GET", "/api/test-accounts")).status).toBe(403);
    expect((await post(cookie, "/api/test-accounts/leave")).status).toBe(403);
  });

  it("neither opens nor deletes a real learner or another admin's test account", async () => {
    const { web, cookie, post } = await arrange();
    const learner = await arrangeOnboardedTranslator(uniqueTelegramId());
    const other = await arrange();
    const foreign = await other.post(other.cookie, "/api/test-accounts");

    for (const id of [learner, foreign.id]) {
      expect((await post(cookie, `/api/test-accounts/${id}/open`)).status).toBe(404);
      expect((await web.call(cookie, "DELETE", `/api/test-accounts/${id}`)).status).toBe(404);
      expect(await userRepository.findById(id)).not.toBeNull();
    }
  });

  it("does not return to an account that is no longer an admin's", async () => {
    const { adminId, cookie, post } = await arrange();
    const test = await post(cookie, "/api/test-accounts");
    await userRepository.updateAudienceGroup(adminId, "product");
    expect((await post(test.cookie, "/api/test-accounts/leave")).status).toBe(403);
  });

  it("clears forgotten ones after a day and never one with a payment", async () => {
    const { web, adminId, cookie } = await arrange();
    const [old, paid, fresh] = [
      await testAccountRepository.create(adminId),
      await testAccountRepository.create(adminId),
      await testAccountRepository.create(adminId),
    ];
    const sql = getDb().$client;
    await sql`update test_accounts set created_at = now() - interval '25 hours' where user_id in (${old.id}, ${paid.id})`;
    await sql`insert into payments (user_id, plan, provider, charge_id, amount_minor, currency, status)
      values (${paid.id}, 'free', 'test', ${`charge-${paid.id}`}, 100, 'EUR', 'paid'),
        (${old.id}, 'free', 'test', ${`charge-${old.id}`}, 100, 'EUR', 'failed')`;

    await removeOldTestAccounts(testAccountRepository, new Date());

    expect(await userRepository.findById(old.id)).toBeNull();
    expect(await userRepository.findById(paid.id)).not.toBeNull();
    expect(await userRepository.findById(fresh.id)).not.toBeNull();
    expect((await web.call(cookie, "DELETE", `/api/test-accounts/${paid.id}`)).status).toBe(409);
  });
});
