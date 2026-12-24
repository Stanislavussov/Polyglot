/** A learner's own monster and nickname: saved on the web, read back on every visit, one name per person. */
import { userRepository } from "@polyglot/adapter-db";
import { DEFAULT_MONSTER, type LearnerProfile, nicknamePresets } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { createWebHarness } from "./test-helpers/web-harness.js";

const PEAR = { ...DEFAULT_MONSTER, body: "pear", hair: "mohawk", hairColor: "mint" };

async function signIn(web: Awaited<ReturnType<typeof createWebHarness>>, interfaceLang = "en") {
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId);
  await userRepository.updateSettings(userId, {
    interfaceLang,
    nativeLang: interfaceLang,
    learningLangs: ["en"],
    lastSourceLang: null,
  });
  const { cookie } = await web.login(telegramId);
  const save = (nickname: string, monster: object = PEAR) =>
    web.call(cookie, "PATCH", "/api/profile", { nickname, monster });
  const profile = async () => ((await web.call(cookie, "GET", "/api/me")).body as { profile: LearnerProfile }).profile;
  // Unique per run: the lane's database outlives one test.
  return { save, profile, name: `mo${telegramId}`.slice(0, 19) };
}

describe("a learner's monster and nickname", () => {
  it("gives a random name in the learner's language, the same on every visit", async () => {
    const web = await createWebHarness();
    const learner = await signIn(web, "cs");
    const first = await learner.profile();
    expect(nicknamePresets("cs")).toContain(first.nickname);
    expect(first.monster).toEqual(DEFAULT_MONSTER);
    expect(await learner.profile()).toEqual(first);
    // Two tabs at once must not leave one of them with a name that was not kept.
    const other = await signIn(web, "cs");
    const [left, right] = await Promise.all([other.profile(), other.profile()]);
    expect(left).toEqual(right);
    expect(left.nickname).not.toBe(first.nickname);
  });

  it("keeps the learner's own monster and name", async () => {
    const learner = await signIn(await createWebHarness());
    expect((await learner.save(learner.name)).status).toBe(200);
    expect(await learner.profile()).toEqual({ nickname: learner.name, monster: PEAR });
  });

  it("still saves from a tab opened before a part was dropped, without that part", async () => {
    const learner = await signIn(await createWebHarness());
    expect((await learner.save(learner.name, { ...PEAR, piercing: "nose" })).status).toBe(200);
    expect(await learner.profile()).toEqual({ nickname: learner.name, monster: PEAR });
  });

  it("gives one name to one person, whatever the case, and frees it when they rename", async () => {
    const web = await createWebHarness();
    const [first, second] = [await signIn(web), await signIn(web)];
    await first.save(first.name);
    const before = await second.profile();

    const refused = await second.save(first.name.toUpperCase());
    expect(refused).toMatchObject({ status: 409, body: { code: "nickname_taken" } });
    // A refused name changes nothing, the monster included.
    expect(await second.profile()).toEqual(before);
    // Saving your own name again is not a clash with yourself.
    expect((await first.save(first.name)).status).toBe(200);

    await first.save(`${first.name}x`);
    expect((await second.save(first.name)).status).toBe(200);
  });

  it("refuses a bad name with its reason, and parts that do not exist", async () => {
    const learner = await signIn(await createWebHarness());
    const before = await learner.profile();
    expect(await learner.save("a+b+c")).toMatchObject({
      status: 400,
      body: { code: "invalid_nickname", reason: "characters" },
    });
    expect(await learner.save("")).toMatchObject({ status: 400, body: { reason: "length" } });
    expect((await learner.save(learner.name, { ...PEAR, body: "dragon" })).status).toBe(400);
    expect((await learner.save(learner.name, { body: "pear" })).status).toBe(400);
    expect(await learner.profile()).toEqual(before);
  });
});
