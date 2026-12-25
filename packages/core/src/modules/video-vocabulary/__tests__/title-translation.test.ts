/**
 * Spec — a video's title in the learner's language: translated once and kept for everyone who meets the same title;
 * a kept one costs nothing, and past the daily ceiling only kept ones are answered.
 */
import { describe, expect, it, vi } from "vitest";
import { MAX_TITLES_PER_DAY, translateVideoTitle } from "../title-translation.js";

const RU = { code: "ru", name: "Russian" };

function setup(askedToday = 0) {
  const kept = new Map<string, string>();
  const translate = vi.fn(async (_prompt: string) => ({ translation: " Как стоят мосты " }));
  const logTranslationRequest = vi.fn(async () => undefined);
  const ask = (title = "How bridges stand") =>
    translateVideoTitle(
      {
        settings: { getVideoVocabularyConfig: async () => ({ extractionModelId: "light" }) as never },
        users: { getSettings: async () => null },
        translationRequests: { countRequestsInWindow: async () => askedToday, logTranslationRequest } as never,
        ai: { generateObject: translate as never },
        repository: {
          findTitleTranslation: async (text, lang) => kept.get(`${lang}:${text}`) ?? null,
          saveTitleTranslation: async (text, lang, translation) => void kept.set(`${lang}:${text}`, translation),
        },
      },
      7,
      title,
      RU,
    );
  return { ask, translate, kept, logTranslationRequest };
}

describe("translateVideoTitle", () => {
  it("asks the model once and answers the next reader from the kept copy", async () => {
    const { ask, translate, logTranslationRequest } = setup();
    expect(await ask()).toEqual({ status: "done", translation: "Как стоят мосты" });
    expect(await ask()).toEqual({ status: "done", translation: "Как стоят мосты" });
    expect(translate).toHaveBeenCalledOnce();
    expect(logTranslationRequest).toHaveBeenCalledOnce();
  });

  it("past the ceiling answers only what is kept", async () => {
    const { ask, translate, kept } = setup(MAX_TITLES_PER_DAY);
    kept.set("ru:Known", "Известное");
    expect(await ask("Known")).toEqual({ status: "done", translation: "Известное" });
    expect(await ask()).toMatchObject({ status: "limit", resetAt: expect.any(Date) });
    expect(translate).not.toHaveBeenCalled();
  });
});
