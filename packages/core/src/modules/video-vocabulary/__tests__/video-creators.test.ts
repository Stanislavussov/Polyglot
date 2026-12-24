/**
 * Spec — browsing videos by creator:
 *
 * 1. Each learning language offers popular native creators — podcasters and interviewers,
 *    streamers and bloggers, journalists — grouped by audience, every group non-empty and
 *    every creator id unique within the language. Kazakh has none, for the reason it has
 *    no curated starter videos (YouTube has no Kazakh ASR).
 * 2. Picking a creator searches by their name in that language; their own channel's
 *    videos come first.
 * 3. A free-text search runs as typed (trimmed); a blank one searches nothing.
 * 4. Only full-length videos, 20 minutes to 2 hours, are offered — extraction is tuned
 *    for that range, a short clip yields too few phrases, and longer ones get slow and
 *    costly. Unknown durations are dropped too, along with duplicates, and the list is capped.
 * 5. An unknown creator or a language without creators returns null without searching.
 * 6. A creator's picture comes from a channel of their very name, else from one that shares
 *    the name and has at least two of the found videos; otherwise there is none.
 * 7. Missing pictures are filled in for every creator; known ones are not searched again.
 * 8. Three failed searches in a row end the filling; a single one does not.
 */
import { describe, expect, it, vi } from "vitest";
import type { FoundVideo, VideoSearchPort } from "../../../ports/video-search.port.js";
import type { CreatorAvatar } from "../../../ports/video-vocabulary.repository.js";
import {
  creatorAvatar,
  fillCreatorAvatars,
  findVideos,
  getVideoCreatorGroups,
  getVideoCreatorLanguages,
  MAX_FOUND_VIDEOS,
  VIDEO_CREATOR_GROUPS,
} from "../video-creators.js";

function video(id: string, durationSeconds: number | null = 3600, channel = "Someone"): FoundVideo {
  return {
    videoId: id.padEnd(11, "x"),
    title: `Video ${id}`,
    channel,
    durationSeconds,
    views: null,
    channelAvatarUrl: null,
  };
}

function fakeSearch(results: FoundVideo[]): VideoSearchPort & { search: ReturnType<typeof vi.fn> } {
  return { search: vi.fn().mockResolvedValue(results) };
}

describe("video creators — catalogue", () => {
  it("covers the curated starter languages and leaves Kazakh out", () => {
    expect([...getVideoCreatorLanguages()].sort()).toEqual([
      "cs",
      "de",
      "en",
      "es",
      "fr",
      "it",
      "pl",
      "pt",
      "ru",
      "uk",
    ]);
    expect(getVideoCreatorGroups("kk")).toEqual([]);
  });

  it("groups every language's creators by known audience, none empty, ids unique", () => {
    for (const lang of getVideoCreatorLanguages()) {
      const groups = getVideoCreatorGroups(lang);
      expect(groups.length, lang).toBeGreaterThan(0);
      const ids = groups.flatMap((group) => group.creators.map((creator) => creator.id));
      expect(new Set(ids).size, lang).toBe(ids.length);
      for (const group of groups) {
        expect(VIDEO_CREATOR_GROUPS, lang).toContain(group.group);
        expect(group.creators.length, `${lang}/${group.group}`).toBeGreaterThan(0);
      }
    }
  });
});

describe("video creators — findVideos", () => {
  it("searches a creator by name and puts their own channel first", async () => {
    const search = fakeSearch([video("other"), video("own", 3600, "Gronkh")]);
    const found = await findVideos(search, "de", { creator: "gronkh" });
    expect(search.search).toHaveBeenCalledWith("Gronkh", "de");
    expect(found?.map((v) => v.title)).toEqual(["Video own", "Video other"]);
  });

  it("searches free text as typed, trimmed", async () => {
    const search = fakeSearch([video("a")]);
    await findVideos(search, "cs", { query: "  hokej  " });
    expect(search.search).toHaveBeenCalledWith("hokej", "cs");
  });

  it("keeps only 20 minute – 2 hour videos, once each, capped", async () => {
    const many = Array.from({ length: MAX_FOUND_VIDEOS + 3 }, (_, i) => video(`v${i}`));
    const search = fakeSearch([
      video("short", 1199),
      video("long", 7201),
      video("unknown", null),
      video("edge-low", 1200),
      video("edge-low"),
      video("edge-high", 7200),
      ...many,
    ]);
    const found = await findVideos(search, "en", { query: "travel" });
    expect(found?.map((v) => v.videoId)).toEqual(
      ["edge-low", "edge-high", ...many.map((v) => v.videoId)]
        .map((id) => id.padEnd(11, "x"))
        .slice(0, MAX_FOUND_VIDEOS),
    );
  });

  it("returns null without searching for an unknown creator, a creatorless language or a blank query", async () => {
    const search = fakeSearch([video("a")]);
    expect(await findVideos(search, "en", { creator: "nope" })).toBeNull();
    expect(await findVideos(search, "kk", { creator: "gronkh" })).toBeNull();
    expect(await findVideos(search, "kk", { query: "тамақ" })).toBeNull();
    expect(await findVideos(search, "en", { query: "   " })).toBeNull();
    expect(search.search).not.toHaveBeenCalled();
  });
});

describe("creatorAvatar", () => {
  const by = (channel: string, id: string) => ({
    ...video(id, 3600, channel),
    channelAvatarUrl: `https://a/${channel}`,
  });

  it("takes the channel of that very name over a namesake with more videos", () => {
    const videos = [by("Ludwig Museum", "a"), by("Ludwig Museum", "b"), by("ludwig", "c")];
    expect(creatorAvatar("en", "ludwig", videos)).toBe("https://a/ludwig");
  });

  it("takes a channel that shares the name when it has several of the videos", () => {
    expect(creatorAvatar("ru", "редакция-пивоваров", [by("Редакция", "a"), by("Редакция", "b")])).toBe(
      "https://a/Редакция",
    );
  });

  it("has none when only a stranger or a single namesake turned up", () => {
    expect(creatorAvatar("en", "ludwig", [by("Ludwig Museum", "a"), by("Clips", "b")])).toBeNull();
    expect(creatorAvatar("en", "nobody", [by("nobody", "a")])).toBeNull();
  });
});

describe("fillCreatorAvatars", () => {
  const everyone = getVideoCreatorLanguages().flatMap((language) =>
    getVideoCreatorGroups(language).flatMap((group) => group.creators.map((creator) => ({ language, ...creator }))),
  );
  const own = async (name: string) => [{ ...video("a", 3600, `${name}!`), channelAvatarUrl: `https://a/${name}` }];
  const setup = (search: VideoSearchPort["search"], known: CreatorAvatar[] = []) => {
    const saveCreatorAvatar = vi.fn(async (_avatar: CreatorAvatar) => {});
    const repository = { findCreatorAvatars: async () => known, saveCreatorAvatar };
    return {
      saveCreatorAvatar,
      run: () => fillCreatorAvatars({ search: { search }, repository, pause: async () => {} }),
    };
  };

  it("finds a picture for everyone but those who have one", async () => {
    const [first, second] = everyone;
    const search = vi.fn(own);
    const known = [{ language: first!.language, creatorId: first!.id, avatarUrl: "https://a/known" }];
    const { run, saveCreatorAvatar } = setup(search, known);
    expect(await run()).toEqual({ saved: everyone.length - 1, notFound: [], failed: 0 });
    expect(search).not.toHaveBeenCalledWith(first!.name, first!.language);
    expect(saveCreatorAvatar).toHaveBeenCalledWith({
      language: second!.language,
      creatorId: second!.id,
      avatarUrl: `https://a/${second!.name}`,
    });
  });

  it("goes on after one failed search", async () => {
    const { run } = setup(vi.fn(own).mockRejectedValueOnce(new Error("timeout")));
    expect(await run()).toEqual({ saved: everyone.length - 1, notFound: [], failed: 1 });
  });

  it("stops after three failures in a row", async () => {
    const search = vi.fn(async () => Promise.reject(new Error("blocked")));
    expect(await setup(search).run()).toEqual({ saved: 0, notFound: [], failed: 3 });
    expect(search).toHaveBeenCalledTimes(3);
  });
});
