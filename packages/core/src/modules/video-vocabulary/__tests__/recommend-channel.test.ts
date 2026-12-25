/**
 * Spec — a learner recommends a channel to the others:
 *
 * 1. A link that leads to no channel is refused before anything is asked of the model.
 * 2. A channel is offered only when the model says it speaks the language and suits everyone; recommending it is also
 *    a like. A refused one is remembered and not checked again.
 * 3. One already on offer only gets the like; a news channel of ours stays out.
 * 4. A channel with nothing long enough to extract is refused, and a sixth new channel in a day too.
 */
import { describe, expect, it, vi } from "vitest";
import type { ChannelRecommendation } from "../../../ports/video-feedback.repository.js";
import { CREATOR_CATALOG } from "../creator-catalog.js";
import { recommendChannel } from "../recommend-channel.js";
import { allCreators } from "../video-creators.js";

const EN = { code: "en", name: "English" };
const ID = "UCnewchannel000000000000";

function setup(options: { verdict?: object; resolved?: string | null; seconds?: number; today?: number } = {}) {
  const kept: ChannelRecommendation[] = [];
  const likes: string[] = [];
  const check = vi.fn(async (_prompt: string) => options.verdict ?? { speaksTheLanguage: true, suitable: true });
  const saveCreatorProfile = vi.fn(async () => undefined);
  const video = { videoId: "x", title: "How bridges stand", views: 1, publishedAt: null };
  const recommend = (lang = EN) =>
    recommendChannel(
      {
        links: { resolve: async () => (options.resolved === undefined ? ID : options.resolved) },
        channels: {
          read: async () => ({
            name: "Bridges",
            description: "Engineering",
            avatarUrl: null,
            videos: [{ ...video, durationSeconds: options.seconds ?? 900 }],
          }),
        },
        ai: { generateObject: check as never },
        settings: {
          getVideoVocabularyConfig: async () => ({
            monthlyLimit: 1,
            minPhrases: 1,
            maxPhrases: 1,
            extractionModelId: "light",
          }),
        },
        repository: { saveCreatorProfile },
        feedback: {
          findRecommendation: async (language, channelId) =>
            kept.find((row) => row.language === language && row.channelId === channelId) ?? null,
          saveRecommendation: async (_userId, row) => void kept.push(row),
          countRecommendationsSince: async () => options.today ?? 0,
          saveLike: async (_userId, id) => void likes.push(id),
        },
      },
      7,
      lang,
      "https://www.youtube.com/@bridges",
    );
  return { recommend, check, kept, likes, saveCreatorProfile };
}

describe("recommendChannel", () => {
  it("offers a channel that passed the check, liked by who recommended it", async () => {
    const { recommend, check, kept, likes, saveCreatorProfile } = setup();
    expect(await recommend()).toEqual({ status: "added", name: "Bridges" });
    expect(check.mock.calls[0]![0]).toContain("How bridges stand");
    expect(kept).toEqual([{ language: "en", channelId: ID, name: "Bridges", fit: true }]);
    expect(likes).toEqual([ID]);
    expect(saveCreatorProfile).toHaveBeenCalledOnce();

    expect(await recommend()).toEqual({ status: "known", name: "Bridges" });
    expect(check).toHaveBeenCalledOnce();
  });

  it.each([
    { speaksTheLanguage: false, suitable: true },
    { speaksTheLanguage: true, suitable: false },
  ])("remembers a refused channel and does not check it again: %o", async (verdict) => {
    const { recommend, check, likes, saveCreatorProfile } = setup({ verdict });
    expect(await recommend()).toEqual({ status: "not_fit" });
    expect(await recommend()).toEqual({ status: "not_fit" });
    expect(check).toHaveBeenCalledOnce();
    expect(likes).toEqual([]);
    expect(saveCreatorProfile).not.toHaveBeenCalled();
  });

  it("only likes a channel we already offer, and keeps the news out", async () => {
    const ours = allCreators("en")[0]!;
    const known = setup({ resolved: ours.channelId });
    expect(await known.recommend()).toEqual({ status: "known", name: ours.name });
    expect(known.likes).toHaveLength(1);

    const [code, { news }] = Object.entries(CREATOR_CATALOG).find(([, catalog]) => catalog.news?.length)!;
    const reported = setup({ resolved: news![0]!.channelId });
    expect(await reported.recommend({ code, name: code })).toEqual({ status: "not_fit" });
    expect([...known.check.mock.calls, ...reported.check.mock.calls]).toEqual([]);
  });

  it("asks the model nothing about a bad link, a channel of short videos, a sixth one in a day or another language", async () => {
    const cases = [
      [setup({ resolved: null }), "invalid_link", EN],
      [setup({ seconds: 60 }), "not_fit", EN],
      [setup({ today: 5 }), "daily_limit", EN],
      [setup(), "not_fit", { code: "kk", name: "Kazakh" }],
    ] as const;
    for (const [{ recommend, check, kept }, status, lang] of cases) {
      expect(await recommend(lang)).toEqual({ status });
      expect(check).not.toHaveBeenCalled();
      expect(kept).toEqual([]);
    }
  });
});
