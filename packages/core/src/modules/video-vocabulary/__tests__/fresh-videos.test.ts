/**
 * Spec — the day's videos:
 *
 * 1. The first ask of a day reads the vetted channels, lets a model leave out what does not fit, and keeps the
 *    choice; later asks of the day, and asks made meanwhile, cost nothing.
 * 2. Only videos of the last week, older than a few hours and of a length worth extracting count; the most watched
 *    per hour lead, one per channel, six at most.
 * 3. When YouTube or the model fails, the last kept day is shown; with none kept it fails, and YouTube rests
 *    for ten minutes before the next try.
 */
import { describe, expect, it, vi } from "vitest";
import type { ChannelVideo, VideoChannel } from "../../../ports/video-channel.port.js";
import type { FreshVideosDay } from "../../../ports/video-vocabulary.repository.js";
import { createFreshVideos } from "../fresh-videos.js";

const NOW = new Date("2026-12-25T12:00:00Z");
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);
const upload = (videoId: string, over: Partial<ChannelVideo> = {}): ChannelVideo => ({
  videoId,
  title: videoId,
  durationSeconds: 900,
  views: 1000,
  publishedAt: hoursAgo(24),
  ...over,
});

function setup(uploads: (nth: number) => ChannelVideo[], fit?: (prompt: string) => number[]) {
  const clock = { now: NOW };
  const days = new Map<string, FreshVideosDay>();
  const order = new Map<string, number>();
  const read = vi.fn(async (channelId: string): Promise<VideoChannel> => {
    if (!order.has(channelId)) order.set(channelId, order.size);
    return { name: "", description: "", avatarUrl: null, videos: uploads(order.get(channelId)!) };
  });
  const all = (prompt: string) => [...prompt.matchAll(/^(\d+)\. \[/gm)].map((match) => Number(match[1]));
  const choose = vi.fn(async (prompt: string) => ({ fit: (fit ?? all)(prompt) }));
  const fresh = createFreshVideos({
    channels: { read },
    ai: { generateObject: choose as never },
    settings: {
      getVideoVocabularyConfig: async () => ({
        monthlyLimit: 1,
        minPhrases: 1,
        maxPhrases: 1,
        extractionModelId: "light",
      }),
    },
    repository: {
      findFreshVideos: async ([lang]) => [...days.values()].filter((day) => day.language === lang),
      saveFreshVideos: async (day) => void days.set(day.language, day),
    },
    now: () => clock.now,
  });
  return { fresh, read, choose, days, clock };
}

describe("the day's videos", () => {
  it("chooses once a day, however many ask, and again the next day", async () => {
    const { fresh, read, choose, clock } = setup((nth) => [upload(`v${nth}`)]);
    const [first, second] = await Promise.all([fresh("en"), fresh("en")]);
    expect(first).toHaveLength(6);
    expect(second).toEqual(first);
    const reads = read.mock.calls.length;
    await fresh("en");
    expect(choose).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(reads);
    clock.now = new Date("2026-12-26T00:00:01Z");
    await fresh("en");
    expect(choose).toHaveBeenCalledTimes(2);
  });

  it("takes the most watched fitting video of a channel, recent and long enough", async () => {
    const { fresh } = setup((nth) =>
      nth > 0
        ? []
        : [
            upload("just-out", { publishedAt: hoursAgo(1), views: 9e6 }),
            upload("old", { publishedAt: hoursAgo(200), views: 9e6 }),
            upload("short", { durationSeconds: 60, views: 9e6 }),
            upload("undated", { publishedAt: null, views: 9e6 }),
            upload("quiet", { views: 10 }),
            upload("loud", { views: 5000 }),
          ],
    );
    expect((await fresh("en")).map(({ videoId }) => videoId)).toEqual(["loud"]);
  });

  it("shows only what the model lets through", async () => {
    const { fresh } = setup(
      (nth) => (nth > 0 ? [] : [upload("election", { views: 5000 }), upload("whales")]),
      () => [2, 99],
    );
    expect((await fresh("en")).map(({ videoId }) => videoId)).toEqual(["whales"]);
  });

  it("keeps the last day's videos while a new choice fails, and rests before trying again", async () => {
    const { fresh, read, clock } = setup((nth) => [upload(`v${nth}`)]);
    const kept = await fresh("en");
    clock.now = new Date("2026-12-26T09:00:00Z");
    read.mockRejectedValue(new Error("blocked"));
    expect(await fresh("en")).toEqual(kept);
    const reads = read.mock.calls.length;
    expect(await fresh("en")).toEqual(kept);
    expect(read).toHaveBeenCalledTimes(reads);
    clock.now = new Date("2026-12-26T09:11:00Z");
    await fresh("en");
    expect(read.mock.calls.length).toBeGreaterThan(reads);
  });

  it("shows nothing unchecked when the model fails and no day is kept", async () => {
    const { fresh, choose, days } = setup((nth) => [upload(`v${nth}`)]);
    choose.mockRejectedValue(new Error("model down"));
    await expect(fresh("en")).rejects.toThrow("model down");
    expect(days.size).toBe(0);
  });

  it("asks nobody for a language without channels", async () => {
    const { fresh, read } = setup(() => []);
    expect(await fresh("kk")).toEqual([]);
    expect(read).not.toHaveBeenCalled();
  });
});
