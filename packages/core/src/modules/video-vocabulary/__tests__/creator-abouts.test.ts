/**
 * Spec — what a creator is about, in the reader's language: one model call writes the lines still missing for a
 * language pair, they are kept for everyone, and a creator the model knows nothing about is not asked for again.
 */
import { describe, expect, it, vi } from "vitest";
import type { CreatorAbout } from "../../../ports/video-vocabulary.repository.js";
import { createCreatorAbouts } from "../creator-abouts.js";
import { allCreators } from "../video-creators.js";

const RU = { lang: "ru", name: "Russian" };
const [first, second, third, undescribed] = allCreators("en");

function setup(channels: { number: number; about: string }[]) {
  const kept: CreatorAbout[] = [];
  const write = vi.fn(async (_prompt: string) => ({ channels }));
  const abouts = createCreatorAbouts({
    ai: { generateObject: write as never },
    settings: {
      getVideoVocabularyConfig: async () => ({
        monthlyLimit: 1,
        minPhrases: 1,
        maxPhrases: 1,
        extractionModelId: "light",
      }),
    },
    repository: {
      findCreatorProfiles: async () =>
        [first, second, third].map((creator) => ({
          language: "en",
          creatorId: creator!.id,
          avatarUrl: null,
          description: `Words of ${creator!.name}`,
        })),
      findCreatorAbouts: async (_langs, readerLang) => kept.filter((row) => row.readerLang === readerLang),
      saveCreatorAbouts: async (rows) => void kept.push(...rows),
    },
  });
  return { abouts, write, kept };
}

describe("creator abouts", () => {
  it("writes the missing lines once and keeps them for everyone", async () => {
    const { abouts, write } = setup([
      { number: 1, about: " Вечернее шоу со звёздами. " },
      { number: 2, about: "x".repeat(400) },
      { number: 50, about: "Никто" },
    ]);
    const [lines] = await Promise.all([abouts("en", RU), abouts("en", RU)]);
    // Too long and left out are both "nothing to say"; one never read stays open.
    expect(Object.fromEntries(lines!)).toEqual({
      [first!.id]: "Вечернее шоу со звёздами",
      [second!.id]: "",
      [third!.id]: "",
    });
    expect(lines!.has(undescribed!.id)).toBe(false);
    expect(await abouts("en", RU)).toEqual(lines);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0]![0]).toContain(`Words of ${first!.name}`);
  });

  it("writes them anew for a reader of another language", async () => {
    const { abouts, write } = setup([{ number: 1, about: "Talk show" }]);
    await abouts("en", RU);
    await abouts("en", { lang: "cs", name: "Czech" });
    expect(write).toHaveBeenCalledTimes(2);
  });
});
