/**
 * Spec — the web's translate card arrives without its folded parts, and each is written when it is opened.
 *
 * 1. With `lazyDetails` the card has its translations and synonyms, names the parts it lacks, and the AI is not asked
 *    for them. Without it (a page from before) the card is whole.
 * 2. Opening a part costs one AI call, spends no translation, and hands back the signed card with the part on it.
 * 3. The token is the permission: a forged one, someone else's, or a part the card does not lack is refused.
 * 4. Save answers with a word whose missing parts are then written behind it, and opened parts are saved as read.
 * 5. A part opened while Save is still writing it waits for that one, and the AI is not asked twice.
 * 6. A native block of a studied word is never deferred.
 */
import { describe, expect, it, vi } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { deterministicTranslateAi } from "../../bot/src/test-helpers/integration/translate-ai-mock.js";
import { createWebHarness } from "./test-helpers/web-harness.js";

interface Card {
  deferredDetails: string[];
  saveToken: string;
  sourceUsage: { explanation: string; synonyms: string[]; examples: unknown[] } | null;
  translations: { lang: string; text: string; synonyms: string[]; usageNote: string | null; examples: unknown[] }[];
}
interface Part {
  part: string;
  translation: Card["translations"][number] | null;
  sourceUsage: Card["sourceUsage"];
  saveToken: string;
}

async function setup(settings: { nativeLang: string; learningLangs: string[] }) {
  const ai = deterministicTranslateAi();
  const prompts: string[] = [];
  const generateObject = ai.generateObject!;
  const web = await createWebHarness({
    ai: {
      ...ai,
      generateObject: (prompt, ...rest) => {
        prompts.push(prompt);
        return generateObject(prompt, ...rest);
      },
    },
  });
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId, settings);
  const { cookie } = await web.login(telegramId);
  const post = async <T>(url: string, body: unknown) => {
    const res = await web.call(cookie, "POST", url, body);
    return { status: res.status, body: res.body as T };
  };
  return { web, userId, prompts, post };
}

describe("web card details", () => {
  it("leaves the folded parts out until one is opened", async () => {
    const { web, userId, prompts, post } = await setup({ nativeLang: "en", learningLangs: ["cs", "de"] });

    const { body: card } = await post<Card>("/api/translate", { text: "hello", lazyDetails: true });

    expect(card.deferredDetails).toEqual(["cs", "de"]);
    expect(card.translations[0]).toMatchObject({ text: "ahoj", synonyms: ["nazdar"], usageNote: null, examples: [] });
    expect(prompts.some((prompt) => prompt.includes("exactly 3 short examples"))).toBe(false);

    const spent = () =>
      web.bot.services.translationRequestRepository.countRequestsInWindow(
        userId,
        "hello",
        new Date(Date.now() - 60_000),
      );
    const before = await spent();
    prompts.length = 0;
    const opened = await post<Part>("/api/translate/details", { token: card.saveToken, part: "cs" });

    expect(opened.status).toBe(200);
    expect(opened.body.translation).toMatchObject({ lang: "cs", text: "ahoj", usageNote: "informal greeting" });
    expect(opened.body.translation?.examples).toHaveLength(1);
    expect(prompts).toHaveLength(1);
    expect(await spent()).toBe(before);
    const again = await post("/api/translate/details", { token: opened.body.saveToken, part: "cs" });
    expect(again.status).toBe(404);
  });

  it("gives a page that does not ask for lazy details the whole card", async () => {
    const { post } = await setup({ nativeLang: "en", learningLangs: ["cs"] });
    const { body: card } = await post<Card>("/api/translate", { text: "hello" });
    expect(card.deferredDetails).toEqual([]);
    expect(card.translations[0]?.usageNote).toBe("informal greeting");
    expect(card.translations[0]?.examples).toHaveLength(1);
  });

  it("defers the note about a studied word, never its native block", async () => {
    const { post } = await setup({ nativeLang: "ru", learningLangs: ["en", "cs"] });
    const { body: card } = await post<Card>("/api/translate", { text: "hello", sourceLang: "en", lazyDetails: true });

    expect([...card.deferredDetails].sort()).toEqual(["cs", "source"]);
    expect(card.sourceUsage).toMatchObject({ explanation: "", synonyms: ["hi"], examples: [] });
    const opened = await post<Part>("/api/translate/details", { token: card.saveToken, part: "source" });
    expect(opened.body.sourceUsage).toMatchObject({ explanation: "a greeting", synonyms: ["hi"] });
    expect(opened.body.sourceUsage?.examples).toHaveLength(1);
  });

  it("refuses a forged card, someone else's card and a part it does not lack", async () => {
    const owner = await setup({ nativeLang: "en", learningLangs: ["cs"] });
    const other = await setup({ nativeLang: "en", learningLangs: ["cs"] });
    const { body: card } = await owner.post<Card>("/api/translate", { text: "hello", lazyDetails: true });
    const ask = { token: card.saveToken, part: "cs" };
    expect((await other.post("/api/translate/details", ask)).status).toBe(403);
    expect((await owner.post("/api/translate/details", { ...ask, token: `${ask.token}x` })).status).toBe(403);
    expect((await owner.post("/api/translate/details", { ...ask, part: "de" })).status).toBe(404);
  });

  it("saves at once and writes the missing parts behind it, then reads them from the dictionary", async () => {
    const { web, prompts, post } = await setup({ nativeLang: "ru", learningLangs: ["en", "cs"] });
    const { body: card } = await post<Card>("/api/translate", { text: "hello", sourceLang: "en", lazyDetails: true });

    const { body: saved } = await post<{ entryId: number }>("/api/translate/save", { token: card.saveToken });

    await vi.waitFor(async () => {
      const entry = await web.bot.services.vocabularyRepository.findById(saved.entryId);
      expect(entry?.sourceUsage?.explanation).toBe("a greeting");
      const czech = entry?.translations.find((item) => item.usageNote !== null);
      expect(czech?.details?.examples).toHaveLength(1);
      expect(czech?.details?.synonyms).toEqual([{ text: "nazdar" }]);
    });
    prompts.length = 0;
    const opened = await post<Part>("/api/translate/details", { token: card.saveToken, part: "cs" });
    expect(opened.body.translation?.usageNote).toBe("informal greeting");
    expect(prompts).toEqual([]);
  });

  it("waits for the parts Save is writing instead of asking for them twice", async () => {
    const { prompts, post } = await setup({ nativeLang: "en", learningLangs: ["cs", "de"] });
    const { body: card } = await post<Card>("/api/translate", { text: "hello", lazyDetails: true });
    prompts.length = 0;

    await post("/api/translate/save", { token: card.saveToken });
    const opened = await post<Part>("/api/translate/details", { token: card.saveToken, part: "cs" });

    expect(opened.body.translation?.usageNote).toBe("informal greeting");
    expect(prompts).toHaveLength(2);
  });
});
