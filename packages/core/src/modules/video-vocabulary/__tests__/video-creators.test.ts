/**
 * Spec — browsing videos by creator:
 *
 * 1. Each learning language offers vetted channels by topic, every group non-empty, every creator and
 *    channel once per language. Kazakh has none (YouTube has no Kazakh ASR). News channels are never offered.
 * 2. Another handful of creators leads a group each day; nobody is lost from it.
 * 3. A creator's videos are read from their own channel, 5 minutes to 6 hours, full-length ones first.
 * 4. A free-text search runs as typed (trimmed); a blank one searches nothing. Unknown durations and
 *    duplicates are dropped, and the list is capped.
 * 5. An unknown creator or a language without creators returns null without asking YouTube.
 * 6. Profiles are read for every creator without a description; known ones are not read again.
 * 7. Three failures in a row end the filling; a single one does not.
 */
import { describe, expect, it, vi } from "vitest";
import type { ChannelVideo, VideoChannel } from "../../../ports/video-channel.port.js";
import type { FoundVideo } from "../../../ports/video-search.port.js";
import type { CreatorProfile } from "../../../ports/video-vocabulary.repository.js";
import { CREATOR_CATALOG } from "../creator-catalog.js";
import {
  allCreators,
  CREATORS_SHOWN,
  fillCreatorProfiles,
  findCreatorVideos,
  findVideos,
  getVideoCreatorGroups,
  getVideoCreatorLanguages,
  MAX_FOUND_VIDEOS,
} from "../video-creators.js";

const DAY = new Date("2026-12-25T10:00:00Z");
const NEXT_DAY = new Date("2026-12-26T10:00:00Z");

function video(id: string, durationSeconds: number | null = 3600): FoundVideo {
  return {
    videoId: id.padEnd(11, "x"),
    title: `Video ${id}`,
    channel: "Someone",
    durationSeconds,
    views: null,
    channelAvatarUrl: null,
  };
}

const onChannel = (id: string, durationSeconds: number | null): ChannelVideo => ({
  videoId: id,
  title: id,
  durationSeconds,
  views: 5,
  publishedAt: DAY,
});

describe("video creators — catalogue", () => {
  it("covers the curated starter languages and leaves Kazakh out", () => {
    expect([...getVideoCreatorLanguages()].sort().join()).toBe("cs,de,en,es,fr,it,pl,pt,ru,uk");
    expect(getVideoCreatorGroups("kk", DAY)).toEqual([]);
  });

  it("offers every topic in every language, with each creator and channel once", () => {
    for (const lang of getVideoCreatorLanguages()) {
      const groups = getVideoCreatorGroups(lang, DAY);
      expect(groups.map(({ group }) => group).join(), lang).toBe("life,talk,knowledge,leisure,languages,streamers");
      const listed = [...allCreators(lang), ...(CREATOR_CATALOG[lang]?.news ?? [])];
      expect(new Set(listed.map(({ id }) => id)).size, lang).toBe(listed.length);
      expect(new Set(listed.map(({ channelId }) => channelId)).size, lang).toBe(listed.length);
      for (const { name, channelId } of listed) expect(channelId, name).toMatch(/^UC[\w-]{22}$/);
    }
  });

  it("never offers the news channels", () => {
    const offered = getVideoCreatorGroups("en", DAY).flatMap(({ creators }) => creators.map(({ name }) => name));
    expect(offered).not.toContain("BBC News");
  });

  it("puts other creators first the next day and loses nobody", () => {
    const names = (day: Date) =>
      getVideoCreatorGroups("en", day)
        .find(({ group }) => group === "knowledge")!
        .creators.map(({ name }) => name);
    const lead = names(DAY).slice(0, CREATORS_SHOWN);
    expect(
      names(NEXT_DAY)
        .slice(0, CREATORS_SHOWN)
        .filter((name) => lead.includes(name)),
    ).toEqual([]);
    expect(names(NEXT_DAY).sort()).toEqual(names(DAY).sort());
  });
});

describe("video creators — findCreatorVideos", () => {
  it("reads the creator's own channel and lets full-length videos lead", async () => {
    const videos = [onChannel("clip", 420), onChannel("long", 3600), onChannel("tiny", 299), onChannel("live", null)];
    const read = vi.fn(
      async (): Promise<VideoChannel> => ({ name: "", description: "", avatarUrl: "https://a/g", videos }),
    );
    const found = await findCreatorVideos({ read }, "de", "gronkh");
    expect(read).toHaveBeenCalledWith(allCreators("de").find(({ id }) => id === "gronkh")!.channelId, "de");
    expect(found?.map(({ videoId }) => videoId)).toEqual(["long", "clip"]);
    expect(found?.[0]).toMatchObject({ channel: "Gronkh", channelAvatarUrl: "https://a/g", views: 5 });
  });

  it("returns null without reading for a creator it does not offer", async () => {
    const read = vi.fn();
    expect(await findCreatorVideos({ read }, "en", "gronkh")).toBeNull();
    expect(await findCreatorVideos({ read }, "kk", "gronkh")).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });
});

describe("video creators — findVideos", () => {
  it("searches free text as typed, trimmed", async () => {
    const search = vi.fn(async () => [video("a")]);
    await findVideos({ search }, "cs", "  hokej  ");
    expect(search).toHaveBeenCalledWith("hokej", "cs");
  });

  it("keeps only 5 minute – 6 hour videos, once each, capped", async () => {
    const many = Array.from({ length: MAX_FOUND_VIDEOS + 3 }, (_, i) => video(`v${i}`));
    const edges = [video("low", 300), video("high", 21_600)];
    const search = async () => [
      video("short", 299),
      video("long", 21_601),
      video("unknown", null),
      ...edges,
      edges[0]!,
      ...many,
    ];
    expect(await findVideos({ search }, "en", "travel")).toEqual([...edges, ...many].slice(0, MAX_FOUND_VIDEOS));
  });

  it("returns null without searching for a creatorless language or a blank query", async () => {
    const search = vi.fn();
    expect(await findVideos({ search }, "kk", "тамақ")).toBeNull();
    expect(await findVideos({ search }, "en", "   ")).toBeNull();
    expect(search).not.toHaveBeenCalled();
  });
});

describe("fillCreatorProfiles", () => {
  const everyone = getVideoCreatorLanguages().flatMap((language) =>
    allCreators(language).map((creator) => ({ language, ...creator })),
  );
  const page = async (channelId: string): Promise<VideoChannel> => ({
    name: "",
    description: `About ${channelId}`,
    avatarUrl: `https://a/${channelId}`,
    videos: [],
  });
  const setup = (read: (channelId: string) => Promise<VideoChannel>, known: CreatorProfile[] = []) => {
    const saveCreatorProfile = vi.fn(async (_profile: CreatorProfile) => {});
    const repository = { findCreatorProfiles: async () => known, saveCreatorProfile };
    const run = () => fillCreatorProfiles({ channels: { read }, repository, pause: async () => {} });
    return { saveCreatorProfile, run };
  };

  it("reads everyone but those already described; a picture alone is not enough", async () => {
    const [first, second] = everyone;
    const read = vi.fn(page);
    const { run, saveCreatorProfile } = setup(read, [
      { language: first!.language, creatorId: first!.id, avatarUrl: null, description: "known" },
      { language: second!.language, creatorId: second!.id, avatarUrl: "https://a/namesake", description: null },
    ]);
    expect(await run()).toEqual({ saved: everyone.length - 1, failed: 0 });
    expect(read).not.toHaveBeenCalledWith(first!.channelId, first!.language);
    expect(saveCreatorProfile).toHaveBeenCalledWith({
      language: second!.language,
      creatorId: second!.id,
      avatarUrl: `https://a/${second!.channelId}`,
      description: `About ${second!.channelId}`,
    });
  });

  it("goes on after one failure", async () => {
    const { run } = setup(vi.fn(page).mockRejectedValueOnce(new Error("timeout")));
    expect(await run()).toEqual({ saved: everyone.length - 1, failed: 1 });
  });

  it("stops after three failures in a row", async () => {
    const read = vi.fn(async () => Promise.reject(new Error("blocked")));
    expect(await setup(read).run()).toEqual({ saved: 0, failed: 3 });
  });
});
