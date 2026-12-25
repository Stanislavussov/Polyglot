import type { ChannelVideo, VideoChannelPort } from "../../ports/video-channel.port.js";
import type { FoundVideo, VideoSearchPort } from "../../ports/video-search.port.js";
import type { VideoVocabularyRepository } from "../../ports/video-vocabulary.repository.js";
import {
  CREATOR_CATALOG,
  VIDEO_CREATOR_GROUPS,
  type VideoCreator,
  type VideoCreatorGroupId,
} from "./creator-catalog.js";

export interface VideoCreatorGroup {
  group: VideoCreatorGroupId;
  creators: readonly VideoCreator[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** How many of a group a page shows before "Show more"; each day another handful leads. */
export const CREATORS_SHOWN = 4;

// Long videos give the most phrases (`computePhraseTarget`), so they lead; a talk show's clip is
// shorter and still worth it. Podcasts run three to five hours; what is longer is mostly loops and streams.
const MIN_DURATION_SECONDS = 5 * 60;
const FULL_LENGTH_SECONDS = 20 * 60;
const MAX_DURATION_SECONDS = 6 * 60 * 60;
export const MAX_FOUND_VIDEOS = 10;

function ledByDay(creators: readonly VideoCreator[], day: Date): VideoCreator[] {
  const start = (Math.floor(day.getTime() / DAY_MS) * CREATORS_SHOWN) % creators.length;
  return [...creators.slice(start), ...creators.slice(0, start)];
}

/** Creators on offer for a learning language, by topic, in this day's order; empty when it has none. */
export function getVideoCreatorGroups(lang: string, day: Date): readonly VideoCreatorGroup[] {
  const catalog = CREATOR_CATALOG[lang];
  if (!catalog) return [];
  return VIDEO_CREATOR_GROUPS.flatMap((group) => {
    const creators = catalog[group];
    return creators?.length ? [{ group, creators: ledByDay(creators, day) }] : [];
  });
}

export function getVideoCreatorLanguages(): readonly string[] {
  return Object.keys(CREATOR_CATALOG);
}

export function allCreators(lang: string): VideoCreator[] {
  const catalog = CREATOR_CATALOG[lang];
  return catalog ? VIDEO_CREATOR_GROUPS.flatMap((group) => catalog[group] ?? []) : [];
}

export function fitsExtraction({ durationSeconds }: Pick<ChannelVideo, "durationSeconds">): boolean {
  return durationSeconds !== null && durationSeconds >= MIN_DURATION_SECONDS && durationSeconds <= MAX_DURATION_SECONDS;
}

/** Videos worth extracting for a typed query; null when there is nothing to search. */
export async function findVideos(search: VideoSearchPort, lang: string, typed: string): Promise<FoundVideo[] | null> {
  const query = typed.trim();
  if (!CREATOR_CATALOG[lang] || !query) return null;
  const seen = new Set<string>();
  const found: FoundVideo[] = [];
  for (const video of await search.search(query, lang)) {
    if (!fitsExtraction(video) || seen.has(video.videoId)) continue;
    seen.add(video.videoId);
    found.push(video);
  }
  return found.slice(0, MAX_FOUND_VIDEOS);
}

type ProfileStore = Pick<VideoVocabularyRepository, "findCreatorProfiles" | "saveCreatorProfile">;

/** A creator's latest videos worth extracting, full-length ones first; null for a creator we do not offer. */
export async function findCreatorVideos(
  channels: VideoChannelPort,
  lang: string,
  creatorId: string,
  /** Those learners recommended, beside our own. */
  recommended: readonly VideoCreator[] = [],
): Promise<FoundVideo[] | null> {
  const creator = [...allCreators(lang), ...recommended].find((candidate) => candidate.id === creatorId);
  if (!creator) return null;
  const { videos, avatarUrl } = await channels.read(creator.channelId, lang);
  const isFull = (video: ChannelVideo) => (video.durationSeconds ?? 0) >= FULL_LENGTH_SECONDS;
  return videos
    .filter(fitsExtraction)
    .sort((a, b) => Number(isFull(b)) - Number(isFull(a)))
    .slice(0, MAX_FOUND_VIDEOS)
    .map(({ videoId, title, durationSeconds, views }) => ({
      videoId,
      title,
      channel: creator.name,
      durationSeconds,
      views,
      channelAvatarUrl: avatarUrl,
    }));
}

const PROFILE_GAP_MS = 2_000;
const MAX_FAILURES_IN_A_ROW = 3;

/**
 * Reads the picture and the self-description of every creator who has none kept yet, before a learner asks.
 * One channel at a time with a pause, and none after several failures in a row: YouTube blocks an address that
 * asks too fast, and the same address serves the learners' own requests.
 */
export async function fillCreatorProfiles(deps: {
  channels: VideoChannelPort;
  repository: ProfileStore;
  pause?: (ms: number) => Promise<void>;
}): Promise<{ saved: number; failed: number }> {
  const pause = deps.pause ?? ((ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const languages = [...getVideoCreatorLanguages()];
  const known = new Set(
    (await deps.repository.findCreatorProfiles(languages))
      .filter((profile) => profile.description !== null)
      .map((profile) => `${profile.language}:${profile.creatorId}`),
  );
  const missing = languages.flatMap((language) =>
    allCreators(language)
      .filter((creator) => !known.has(`${language}:${creator.id}`))
      .map((creator) => ({ language, creator })),
  );

  const result = { saved: 0, failed: 0 };
  let failuresInARow = 0;
  for (const { language, creator } of missing) {
    try {
      const { avatarUrl, description } = await deps.channels.read(creator.channelId, language);
      await deps.repository.saveCreatorProfile({ language, creatorId: creator.id, avatarUrl, description });
      result.saved++;
      failuresInARow = 0;
    } catch {
      result.failed++;
      failuresInARow++;
      if (failuresInARow === MAX_FAILURES_IN_A_ROW) break;
    }
    await pause(PROFILE_GAP_MS);
  }
  return result;
}
