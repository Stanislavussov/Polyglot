/**
 * Spec — describing a meme in English:
 *
 * 1. The set: ids of its own, every picture ships with the site at the size it says, and carries its author, a licence
 *    that lets us show it, and the page it came from.
 * 2. The judge is told what the picture shows and why it is funny; the answer has a comment, fixes, the same thought as a
 *    native speaker puts it, and words to keep. No mark and no number.
 * 3. A "fix" of a comma or a capital, or of words the learner never wrote, is not shown; nor is a word they used.
 * 4. A text in another language is told so; one about something else still gets help.
 * 5. The allowance is its own, per plan, and is checked before the AI is called. A judged description is recorded with
 *    zero credits, a failed one not at all.
 * 6. Only a meme of the set, and only for whoever learns English.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_MEME_TALK_CONFIG, MEME_TALK_DAILY_CEILING } from "./config.js";
import { MEMES } from "./memes.js";
import { describeMeme, type MemeTalkDeps, memeTalkLimit } from "./service.js";

const PICTURES = new URL("../../../../../apps/web/public/memes/", import.meta.url);
const user = { id: 7, audienceGroup: "product" as const, subscriptionPlan: "free" as const };
const FIX = { said: "cat want", better: "cat wants", why: "После he, she, it — глагол с -s." };
const REVIEW = {
  isEnglish: true,
  isAboutPicture: true,
  commentOnMeme: "Кот описан хорошо. Добавьте, почему смешно.",
  memeFixes: [FIX],
  nativeVersion: "A cat is begging for a burger.",
  memeWords: [{ text: "beg", meaning: "умолять" }],
};

function setup({ review = {}, used = 0, learns = ["en"], fails = false } = {}) {
  const prompts: string[] = [];
  const generateObject = vi.fn(async (prompt: string) => {
    prompts.push(prompt);
    if (fails) throw new Error("provider down");
    return { ...REVIEW, ...review };
  });
  const logTranslationRequest = vi.fn().mockResolvedValue(1);
  const deps = {
    settings: { getMemeTalkConfig: async () => DEFAULT_MEME_TALK_CONFIG },
    translationRequests: { countRequestsInWindow: async () => used, logTranslationRequest },
    users: {
      getSettings: async () => ({ nativeLang: "ru", interfaceLang: "ru", learningLangs: learns }),
      getLanguageLevels: async () => [{ languageCode: "en", proficiencyLevel: "A2" }],
    },
    ai: { generateObject },
    logEvent: vi.fn(),
  } as unknown as MemeTalkDeps;
  const tell = (description: string, id = MEMES[0]?.id ?? "") => describeMeme({ user, id, description }, deps);
  return { generateObject, logTranslationRequest, prompts, tell };
}

/** Width and height of a lossy WebP: the "VP8 " chunk keeps them 26 bytes into the file. */
const sizeOf = (file: URL): [number, number] => {
  const bytes = readFileSync(file);
  return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
};

describe("the memes", () => {
  it("are real pictures we may show, with their author and licence", () => {
    expect(new Set(MEMES.map(({ id }) => id)).size).toBe(MEMES.length);
    for (const meme of MEMES) {
      const file = new URL(`${meme.id}.webp`, PICTURES);
      expect(existsSync(file), meme.id).toBe(true);
      expect(sizeOf(file), meme.id).toEqual([meme.width, meme.height]);
      expect(meme.license, meme.id).toMatch(/^(Public domain|CC0|CC BY(-SA)? \d\.\d( [a-z]{2})?)$/);
      if (meme.license.startsWith("CC BY")) expect(meme.licenseUrl, meme.id).toMatch(/^https:/);
      expect(meme.source, meme.id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect([meme.author, meme.shows, meme.joke].every(Boolean), meme.id).toBe(true);
    }
    expect(readdirSync(PICTURES).sort()).toEqual(MEMES.map(({ id }) => `${id}.webp`).sort());
  });
});

describe("describeMeme", () => {
  it("judges by what the picture shows and answers with help, not a mark", async () => {
    const { prompts, tell } = setup();
    expect(await tell("The cat want food")).toEqual({
      status: "described",
      comment: REVIEW.commentOnMeme,
      fixes: [FIX],
      natural: REVIEW.nativeVersion,
      words: REVIEW.memeWords,
    });
    expect(prompts[0]).toContain(MEMES[0]?.shows);
    expect(prompts[0]).toContain(MEMES[0]?.joke);
    expect(prompts[0]).toContain("Russian");
  });

  it("drops fixes of punctuation or of words never written, and words the learner used", async () => {
    const { tell } = setup({
      review: {
        memeFixes: [{ ...FIX, said: "the cat", better: "The cat," }, { ...FIX, said: "a dog runs" }, FIX],
        memeWords: [
          { text: "food", meaning: "еда" },
          { text: "beg", meaning: "умолять" },
        ],
      },
    });
    expect(await tell("the cat want food")).toMatchObject({ fixes: [FIX], words: [{ text: "beg" }] });
  });

  it("names a text in another language, and still helps with one about something else", async () => {
    expect(await setup({ review: { isEnglish: false } }).tell("Кот хочет есть")).toEqual({ status: "other_language" });
    expect(await setup({ review: { isAboutPicture: false } }).tell("I like trains")).toMatchObject({
      status: "off_picture",
      natural: REVIEW.nativeVersion,
    });
  });

  it("counts the day by its own allowance, and only what was judged", async () => {
    const free = DEFAULT_MEME_TALK_CONFIG.dailyByPlan.free ?? 0;
    const over = setup({ used: free });
    expect(await over.tell("A cat")).toMatchObject({ status: "limit" });
    expect(over.generateObject).not.toHaveBeenCalled();

    const judged = setup({ used: free - 1 });
    await judged.tell("A cat");
    expect(judged.logTranslationRequest).toHaveBeenCalledTimes(1);

    const failed = setup({ fails: true });
    await expect(failed.tell("A cat")).rejects.toThrow("provider down");
    expect(failed.logTranslationRequest).not.toHaveBeenCalled();

    expect(memeTalkLimit({ ...user, subscriptionPlan: "unlimited" }, DEFAULT_MEME_TALK_CONFIG)).toBe(
      MEME_TALK_DAILY_CEILING,
    );
  });

  it("knows only its own memes, and only for whoever learns English", async () => {
    expect(await setup().tell("A cat", "no-such-meme")).toEqual({ status: "not_found" });
    expect(await setup({ learns: ["de"] }).tell("A cat")).toEqual({ status: "not_found" });
  });
});
