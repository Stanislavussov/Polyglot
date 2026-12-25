/**
 * One channel's latest videos. The "Videos" tab (the web client's own endpoint, no key) knows the lengths and leaves
 * Shorts out, but gives views and dates only as words in the page's language; YouTube's public feed of the same tab
 * has both as numbers for the newest fifteen. Read together, matched by the video's id.
 */
import { asObject, collect, INNERTUBE_TIMEOUT_MS, innertube, isObject, parseDuration } from "./innertube.js";
import type { ChannelPage } from "./types.js";

const FEED_URL = "https://www.youtube.com/feeds/videos.xml?playlist_id=";
// Protobuf: the channel's "Videos" tab, newest first.
const VIDEOS_TAB = "EgZ2aWRlb3PyBgQKAjoA";

interface FeedEntry {
  views: number | null;
  publishedAt: Date | null;
}

export function parseFeed(xml: string): Map<string, FeedEntry> {
  const entries = new Map<string, FeedEntry>();
  for (const [, entry = ""] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const videoId = entry.match(/<yt:videoId>([\w-]{11})</)?.[1];
    if (!videoId) continue;
    const views = entry.match(/<media:statistics[^>]*\bviews="(\d+)"/)?.[1];
    const published = new Date(entry.match(/<published>([^<]+)</)?.[1] ?? "");
    entries.set(videoId, {
      views: views ? Number.parseInt(views, 10) : null,
      publishedAt: Number.isNaN(published.getTime()) ? null : published,
    });
  }
  return entries;
}

export function parseChannelPage(body: unknown, feed: Map<string, FeedEntry>): ChannelPage {
  const about = asObject(asObject(asObject(body).metadata).channelMetadataRenderer);
  const thumbnails = asObject(about.avatar).thumbnails;
  const avatar: unknown = Array.isArray(thumbnails) ? thumbnails[0] : null;
  const avatarUrl = isObject(avatar) && typeof avatar.url === "string" ? avatar.url : null;

  const videos: ChannelPage["videos"] = [];
  for (const card of collect(body, "lockupViewModel")) {
    const videoId = card.contentId;
    const title = asObject(asObject(asObject(card.metadata).lockupMetadataViewModel).title).content;
    if (typeof videoId !== "string" || !/^[\w-]{11}$/.test(videoId) || typeof title !== "string") continue;
    const durations = collect(card.contentImage, "thumbnailBadgeViewModel").map(({ text }) =>
      parseDuration(typeof text === "string" ? text : null),
    );
    const known = feed.get(videoId);
    videos.push({
      videoId,
      title,
      durationSeconds: durations.find((seconds) => seconds !== null) ?? null,
      views: known?.views ?? null,
      publishedAt: known?.publishedAt ?? null,
    });
  }
  return {
    name: typeof about.title === "string" ? about.title : "",
    description: typeof about.description === "string" ? about.description : "",
    // The picture comes 900px wide; a tile needs a fraction of it.
    avatarUrl: avatarUrl?.replace(/=s\d+-/, "=s176-") ?? null,
    videos,
  };
}

/** The feed only adds views and dates, so the page is answered without it. */
async function readFeed(channelId: string): Promise<Map<string, FeedEntry>> {
  try {
    // "UU" + "LF": the uploads playlist without Shorts and streams.
    const response = await fetch(`${FEED_URL}UULF${channelId.slice(2)}`, {
      signal: AbortSignal.timeout(INNERTUBE_TIMEOUT_MS),
    });
    return response.ok ? parseFeed(await response.text()) : new Map();
  } catch {
    return new Map();
  }
}

/** `lang` is the channel's own language: in any other YouTube may translate the titles. */
export async function fetchChannel(channelId: string, lang: string): Promise<ChannelPage> {
  const [body, feed] = await Promise.all([
    innertube("browse", lang, { browseId: channelId, params: VIDEOS_TAB }),
    readFeed(channelId),
  ]);
  if (!asObject(body).metadata) throw new Error(`YouTube answered without the channel ${channelId}`);
  return parseChannelPage(body, feed);
}
