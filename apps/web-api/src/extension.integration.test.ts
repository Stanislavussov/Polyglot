/**
 * Spec — the browser extension over the real app and database (Task 94).
 *
 * 1. Connecting: a signed-in learner's code + the extension's verifier give a token. The token opens
 *    the extension's routes only; the website's cookie does not open them; any origin may call.
 * 2. Disconnecting on the website cuts that browser off at once; another learner cannot do it.
 * 3. A lookup shows the word and saves nothing. A second learner gets the same answer without an AI
 *    call. It uses up no normal translations.
 * 4. Save makes the full card, once, in the default dictionary, and the next lookup knows it is there.
 *    It counts as one normal translation and is refused when those have run out.
 * 5. The word can be heard on demand, by the plan's rule for pronunciation, and only a word we showed
 *    this learner: no free text, no one else's token.
 *    A section the plan lacks comes with the feature to buy, so the card can mark it before it is pressed.
 * 6. The learner arranges the card on the website and the next lookup follows; an unknown section is refused.
 * 7. A section answers once for everybody and counts as a quick translation; etymology needs the plan.
 * 8. The sentence decides the meaning: its answer is not the bare word's, and it is not kept.
 * 9. Looked-up words reach the account only when the extension sends them for that; the learner reads and
 *    deletes them on the website or from the extension, and nobody else sees them.
 * 10. An extension opened for one person is free for them there up to the number a day they were given, word
 *    origins and audio included. The website and the bot keep the same features closed, and the end of the access closes it all.
 */
import { createHash, randomBytes } from "node:crypto";
import {
  productEventRepository,
  promoRepository,
  settingsAdapter,
  translationRequestRepository,
  userRepository,
} from "@polyglot/adapter-db";
import { type AIPort, DEFAULT_QUICK_LOOKUP_CONFIG, isGroupedFeatureId, SettingsService } from "@polyglot/core";
import { describe, expect, it, vi } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { deterministicTranslateAi } from "../../bot/src/test-helpers/integration/translate-ai-mock.js";
import { createWebHarness, type WebHarness } from "./test-helpers/web-harness.js";

const real = new SettingsService(settingsAdapter);

/** The full card's mock plus the lookup's own answer; `lookups` counts only the latter. */
function countingAi() {
  const full = deterministicTranslateAi();
  const calls = { lookups: 0, details: 0, prompts: [] as string[] };
  const generateObject: AIPort["generateObject"] = async (prompt, schema, model, options) => {
    calls.prompts.push(prompt);
    const detail = schema.safeParse({ understood: true, detailLines: ["A greeting."], wikiTitle: "Hello" });
    if (detail.success) {
      calls.details++;
      return detail.data;
    }
    const parsed = schema.safeParse({
      fits: true,
      textLang: "cs",
      real: true,
      lookups: [{ lang: "en", word: "hello", syn: ["hi"] }],
    });
    if (!parsed.success) return full.generateObject!(prompt, schema, model, options);
    calls.lookups++;
    return parsed.data;
  };
  return { ai: { ...full, generateObject }, calls };
}

async function learner(web: WebHarness) {
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId, { nativeLang: "en", learningLangs: ["cs"] });
  const { cookie } = await web.login(telegramId);
  return { userId, cookie };
}

async function post(web: WebHarness, path: string, payload: object, headers: Record<string, string> = {}) {
  const res = await web.app.inject({
    method: "POST",
    url: `/api/ext/${path}`,
    headers: { origin: "chrome-extension://abc", ...headers },
    payload,
  });
  return { status: res.statusCode, headers: res.headers, body: res.body ? res.json() : null };
}

async function connect(web: WebHarness, cookie: string): Promise<{ authorization: string }> {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const issued = await web.call(cookie, "POST", "/api/extensions/code", { challenge });
  const { code } = issued.body as { code: string };
  const res = await post(web, "token", { code, verifier, browser: "Chrome" });
  expect(res.status).toBe(200);
  return { authorization: `Bearer ${res.body.token}` };
}

/** A word no other run has shared yet. */
const freshWord = () => `slovo${[...randomBytes(8)].map((byte) => String.fromCharCode(97 + (byte % 26))).join("")}`;

describe("browser extension", () => {
  it("gives a token that opens the extension's routes and nothing else", async () => {
    const web = await createWebHarness({ ai: countingAi().ai });
    const { cookie } = await learner(web);
    const auth = await connect(web, cookie);

    const looked = await post(web, "lookup", { text: freshWord(), pageLang: "cs" }, auth);
    expect(looked.status).toBe(200);
    expect(looked.headers["access-control-allow-origin"]).toBe("*");

    const elsewhere = await web.app.inject({ method: "GET", url: "/api/settings", headers: auth });
    expect(elsewhere.statusCode).toBe(401);
    expect((await post(web, "lookup", { text: "ahoj" }, { cookie })).status).toBe(401);
    expect((await post(web, "lookup", { text: "ahoj" })).status).toBe(401);
    expect((await post(web, "token", { code: "x", verifier: "v".repeat(43), browser: "Chrome" })).status).toBe(400);

    const preflight = await web.app.inject({ method: "OPTIONS", url: "/api/ext/lookup" });
    expect(preflight.statusCode).toBe(204);
    expect(preflight.headers["access-control-allow-headers"]).toContain("authorization");
  });

  it("is cut off from the website, by its own learner only", async () => {
    const web = await createWebHarness({ ai: countingAi().ai });
    const owner = await learner(web);
    const other = await learner(web);
    const auth = await connect(web, owner.cookie);

    const listed = (await web.call(owner.cookie, "GET", "/api/extensions")).body as {
      items: { id: number; browser: string }[];
    };
    expect(listed.items).toMatchObject([{ browser: "Chrome" }]);
    const path = `/api/extensions/${listed.items[0]?.id}`;
    expect((await web.call(other.cookie, "DELETE", path)).status).toBe(404);
    expect((await post(web, "lookup", { text: freshWord() }, auth)).status).toBe(200);

    expect((await web.call(owner.cookie, "DELETE", path)).status).toBe(204);
    expect((await post(web, "lookup", { text: "ahoj" }, auth)).status).toBe(401);
  });

  it("can disconnect itself", async () => {
    const web = await createWebHarness();
    const { cookie } = await learner(web);
    const auth = await connect(web, cookie);
    expect((await post(web, "disconnect", {}, auth)).status).toBe(204);
    expect((await web.call(cookie, "GET", "/api/extensions")).body).toEqual({ items: [] });
  });

  it("looks a word up without saving it, shares the answer, and spends no normal translations", async () => {
    const { ai, calls } = countingAi();
    const web = await createWebHarness({ ai });
    const first = await learner(web);
    const second = await learner(web);
    const text = freshWord();

    const looked = await post(web, "lookup", { text, pageLang: "cs" }, await connect(web, first.cookie));
    expect(looked.body).toEqual({
      text,
      sourceLang: "cs",
      translations: [{ lang: "en", text: "hello", synonyms: ["hi"] }],
      savedEntryId: null,
      canSave: true,
      audio: { access: expect.any(String), tokens: { cs: expect.any(String) } },
      sections: [
        { id: "translation", mode: "auto" },
        { id: "meaning", mode: "tap" },
        { id: "about", mode: "tap" },
        { id: "etymology", mode: "tap", locked: "etymology" },
      ],
    });
    const again = await post(web, "lookup", { text, pageLang: "cs" }, await connect(web, second.cookie));
    expect(again.body).toMatchObject({ text, translations: looked.body.translations });
    expect(calls.lookups).toBe(1);

    expect(await web.bot.services.vocabularyRepository.countByUser(first.userId)).toBe(0);
    expect(await translationRequestRepository.getUserCreditsInWindow(first.userId, new Date(0))).toBe(0);
  });

  it("speaks the word it showed, to that learner and on their plan only", async () => {
    const generateSpeech = vi.fn().mockResolvedValue({ bytes: new Uint8Array([1, 2, 3]), generationId: null });
    const web = await createWebHarness({ ai: { ...countingAi().ai, generateSpeech } });
    const heard = async (plan: string) => {
      const { cookie, userId } = await learner(web);
      await userRepository.updateSubscriptionPlan(userId, plan);
      const auth = await connect(web, cookie);
      const text = freshWord();
      const { audio } = (await post(web, "lookup", { text, pageLang: "cs" }, auth)).body;
      const play = (headers: Record<string, string>, token: string = audio.tokens.cs) =>
        web.app.inject({ method: "POST", url: "/api/ext/speak", headers, payload: { token } });
      return { auth, text, audio, play };
    };

    const pro = await heard("pro");
    expect(pro.audio.access).toBe("ok");
    const played = await pro.play(pro.auth);
    expect(played.statusCode).toBe(200);
    expect([...played.rawPayload]).toEqual([1, 2, 3]);
    expect(generateSpeech).toHaveBeenCalledWith(expect.objectContaining({ text: pro.text }));
    expect((await pro.play(pro.auth, `${pro.audio.tokens.cs}x`)).statusCode).toBe(400);

    const free = await heard("free");
    expect(free.audio.access).toBe("locked");
    expect((await free.play(free.auth)).statusCode).toBe(403);
    expect((await pro.play(free.auth)).statusCode).toBe(400);
    expect(generateSpeech).toHaveBeenCalledTimes(1);
  });

  it("follows the card the learner arranged on the website", async () => {
    const web = await createWebHarness({ ai: countingAi().ai });
    const { cookie } = await learner(web);
    const auth = await connect(web, cookie);
    const path = "/api/extensions/sections";
    expect((await web.call(cookie, "GET", path)).body).toMatchObject({ locked: ["etymology"] });

    const sections = [
      { id: "usage", mode: "auto" },
      { id: "translation", mode: "tap" },
    ];
    const saved = await web.call(cookie, "PUT", path, { sections });
    expect((saved.body as { sections: unknown[] }).sections).toHaveLength(7);
    expect((await web.call(cookie, "GET", path)).body).toEqual(saved.body);
    const looked = await post(web, "lookup", { text: freshWord(), pageLang: "cs" }, auth);
    expect(looked.body.sections).toEqual(sections);

    expect((await web.call(cookie, "PUT", path, { sections: [{ id: "horoscope", mode: "auto" }] })).status).toBe(400);
  });

  it("answers a section once for everybody, with the article's facts", async () => {
    const { ai, calls } = countingAi();
    const web = await createWebHarness({ ai });
    const article = { title: "Hello", summary: "Hello is a salutation.", url: "https://en.wikipedia.org/wiki/Hello" };
    const find = vi.fn(async (title: string) => (title === "Hello" ? article : null));
    Object.assign(web.bot.services, { encyclopedia: { find } });
    const first = await learner(web);
    const second = await learner(web);
    const asked = { text: freshWord(), sourceLang: "cs", section: "about" };

    const answer = await post(web, "detail", asked, await connect(web, first.cookie));
    expect(answer).toMatchObject({ status: 200, body: { lang: "en", lines: ["A greeting."], article } });
    const again = await post(web, "detail", asked, await connect(web, second.cookie));
    expect(again.body).toEqual(answer.body);
    expect(calls.details).toBe(1);
    const count = (userId: number) =>
      translationRequestRepository.countRequestsInWindow(userId, "[quickLookup]", new Date(0));
    expect([await count(first.userId), await count(second.userId)]).toEqual([1, 0]);
  });

  it("gives etymology to the plans that include it", async () => {
    const web = await createWebHarness({ ai: countingAi().ai });
    const { cookie, userId } = await learner(web);
    const auth = await connect(web, cookie);
    const asked = { text: freshWord(), sourceLang: "cs", section: "etymology" };
    const marked = async () =>
      (await post(web, "lookup", { text: freshWord(), pageLang: "cs" }, auth)).body.sections.filter(
        (section: { locked?: string }) => section.locked,
      );
    expect(await marked()).toEqual([{ id: "etymology", mode: "tap", locked: "etymology" }]);
    expect(await post(web, "detail", asked, auth)).toMatchObject({ status: 403, body: { code: "locked" } });
    await userRepository.updateSubscriptionPlan(userId, "plus");
    expect((await post(web, "detail", asked, auth)).status).toBe(200);
    expect(await marked()).toEqual([]);
  });

  it("is free for a person it was opened for, and only there", async () => {
    const getQuickLookupConfig = async () => ({ ...DEFAULT_QUICK_LOOKUP_CONFIG, dailyByPlan: { free: 1 } });
    const generateSpeech = vi.fn().mockResolvedValue({ bytes: new Uint8Array([1]), generationId: null });
    const web = await createWebHarness({
      ai: { ...countingAi().ai, generateSpeech },
      settings: { getQuickLookupConfig },
    });
    const { cookie, userId } = await learner(web);
    const auth = await connect(web, cookie);
    const grant = (await promoRepository.grantByHand(
      userId,
      { features: ["extension"], limits: { extension: { count: 3, window: "day" } }, plan: null, days: null },
      new Date(),
    ))!;

    const lookup = () => post(web, "lookup", { text: freshWord(), pageLang: "cs" }, auth);
    const origin = () => post(web, "detail", { text: freshWord(), sourceLang: "cs", section: "etymology" }, auth);
    expect((await lookup()).status).toBe(200);
    const { body } = await lookup();
    expect(body.audio.access).toBe("ok");
    expect(body.sections.some((section: { locked?: string }) => section.locked)).toBe(false);
    const spoken = await web.app.inject({
      method: "POST",
      url: "/api/ext/speak",
      headers: auth,
      payload: { token: body.audio.tokens.cs },
    });
    expect(spoken.statusCode).toBe(200);
    expect((await origin()).status).toBe(200);
    expect(await lookup()).toMatchObject({ status: 429, body: { code: "limit", limit: 3 } });
    expect((await web.call(cookie, "GET", "/api/extensions/sections")).body).toMatchObject({ locked: [] });

    const user = (await userRepository.findById(userId))!;
    const elsewhere = await web.bot.services.featureAccess!.listFeatures(user);
    expect([...elsewhere].filter((key) => !isGroupedFeatureId(key))).toEqual(["extension"]);
    expect((await web.call(cookie, "POST", "/api/photo/lookup", { text: freshWord(), sourceLang: "cs" })).status).toBe(
      429,
    );
    await vi.waitFor(async () =>
      expect(await productEventRepository.countForUser(userId, "feature.used", ["extension"], new Date(0))).toBe(2),
    );

    await promoRepository.endGrant(userId, grant.id, new Date());
    expect((await lookup()).status).toBe(429);
    expect((await origin()).status).toBe(403);
  });

  it("asks about the word in its sentence, apart from the bare word", async () => {
    const { ai, calls } = countingAi();
    const web = await createWebHarness({ ai });
    const { cookie } = await learner(web);
    const auth = await connect(web, cookie);
    const text = freshWord();
    const context = `Tohle ${text} stojí u řeky.`;
    const looked = { text, pageLang: "cs" };

    await post(web, "lookup", looked, auth);
    await post(web, "lookup", { ...looked, context }, auth);
    await post(web, "lookup", { ...looked, context }, auth);
    expect(calls.lookups).toBe(2);
    expect(calls.prompts.at(-1)).toContain(context);

    expect((await post(web, "save", { text, sourceLang: "cs", context }, auth)).status).toBe(200);
    expect(calls.prompts.at(-1)).toContain(context);
  });

  it("stops at the daily allowance", async () => {
    const getQuickLookupConfig = async () => ({ ...DEFAULT_QUICK_LOOKUP_CONFIG, dailyByPlan: { free: 1 } });
    const web = await createWebHarness({ ai: countingAi().ai, settings: { getQuickLookupConfig } });
    const auth = await connect(web, (await learner(web)).cookie);
    expect((await post(web, "lookup", { text: freshWord(), pageLang: "cs" }, auth)).status).toBe(200);
    expect(await post(web, "lookup", { text: freshWord(), pageLang: "cs" }, auth)).toMatchObject({
      status: 429,
      body: { code: "limit", limit: 1 },
    });
  });

  it("saves the full card once, as one normal translation, and knows it next time", async () => {
    const web = await createWebHarness({ ai: countingAi().ai });
    const { cookie, userId } = await learner(web);
    const auth = await connect(web, cookie);
    const text = freshWord();

    const saved = await post(web, "save", { text, sourceLang: "cs" }, auth);
    expect(saved.status).toBe(200);
    const again = await post(web, "save", { text, sourceLang: "cs" }, auth);
    expect(again.body).toEqual(saved.body);

    const { entryId } = saved.body as { entryId: number };
    expect(await web.bot.services.vocabularyRepository.countByUser(userId)).toBe(1);
    expect(await web.bot.services.vocabularyDictionaryRepository.entryBelongsToDefault(userId, entryId)).toBe(true);
    expect(await translationRequestRepository.getUserCreditsInWindow(userId, new Date(0))).toBe(1);
    expect((await post(web, "lookup", { text, pageLang: "cs" }, auth)).body).toMatchObject({ savedEntryId: entryId });
  });

  it("refuses to save when the normal translations have run out", async () => {
    const getPlanLimit: SettingsService["getPlanLimit"] = async (plan) => {
      const config = await real.getPlanLimit(plan);
      return config ? { ...config, translationLimit: 0 } : null;
    };
    const web = await createWebHarness({ ai: countingAi().ai, settings: { getPlanLimit } });
    const auth = await connect(web, (await learner(web)).cookie);
    expect(await post(web, "save", { text: freshWord(), sourceLang: "cs" }, auth)).toMatchObject({
      status: 429,
      body: { code: "limit", reason: "plan" },
    });
  });

  it("keeps looked-up words in the account only when told to, and forgets them from either side", async () => {
    const web = await createWebHarness({ ai: countingAi().ai });
    const { cookie } = await learner(web);
    const other = await learner(web);
    const auth = await connect(web, cookie);
    const read = async (who = cookie, query = "") =>
      (await web.call(who, "GET", `/api/extensions/history${query}`)).body as {
        items: { id: number; text: string; url: string | null }[];
        more: boolean;
      };

    await post(web, "lookup", { text: freshWord(), pageLang: "cs" }, auth);
    expect(await read()).toEqual({ items: [], more: false });

    const pod = { text: "pod", translation: "под", context: "Every pod.", url: "https://a.test/x?v=1", title: "Docs" };
    expect((await post(web, "remember", pod, auth)).status).toBe(200);
    await post(web, "remember", { text: "node" }, auth);
    await post(web, "remember", { ...pod, translation: "капсула" }, auth);
    expect((await read()).items).toMatchObject([
      { ...pod, translation: "капсула" },
      { text: "node", url: null },
    ]);
    expect((await read(other.cookie)).items).toEqual([]);
    expect((await post(web, "remember", { ...pod, url: "javascript:alert(1)" }, auth)).status).toBe(400);

    // Someone else's id deletes nothing.
    const [first] = (await read()).items;
    await web.call(other.cookie, "DELETE", `/api/extensions/history/${first!.id}`);
    expect((await read()).items).toHaveLength(2);

    await post(web, "forget", { word: { text: pod.text, url: pod.url } }, auth);
    expect((await read()).items.map((item) => item.text)).toEqual(["node"]);
    await web.call(cookie, "DELETE", `/api/extensions/history/${(await read()).items[0]!.id}`);
    expect((await read()).items).toEqual([]);

    for (let i = 0; i < 31; i++) await post(web, "remember", { text: `word${i}` }, auth);
    const page = await read();
    expect(page.items).toHaveLength(30);
    expect(page.more).toBe(true);
    expect(await read(cookie, `?before=${page.items.at(-1)!.id}`)).toMatchObject({
      items: [{ text: "word0" }],
      more: false,
    });
    await post(web, "forget", {}, auth);
    expect((await read()).items).toEqual([]);
  });
});
