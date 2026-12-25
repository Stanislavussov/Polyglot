/** YouTube search, through the endpoint youtube.com itself calls, so it needs no API key. */
import { collect, innertube, isObject, type Json, parseDuration } from "./innertube.js";
import type { SearchedVideo } from "./types.js";

// Protobuf search filter: type = video, duration = over 20 min, has subtitles/CC. Without
// the subtitle filter most hits have no captions and their extraction fails.
const FILTER_PARAMS = "EgYQARgCKAE=";

function text(value: unknown): string | null {
  if (!isObject(value)) return null;
  if (typeof value.simpleText === "string") return value.simpleText;
  if (Array.isArray(value.runs)) {
    const joined = value.runs.map((run) => (isObject(run) && typeof run.text === "string" ? run.text : "")).join("");
    return joined || null;
  }
  return null;
}

/** "1,234,567 views" → 1234567, whatever the language and its separators; null when there is no number. */
export function parseViews(label: string | null): number | null {
  const digits = label?.replace(/\D/g, "") ?? "";
  return digits ? Number.parseInt(digits, 10) : null;
}

function avatarUrl(renderer: Json): string | null {
  const path = ["channelThumbnailSupportedRenderers", "channelThumbnailWithLinkRenderer", "thumbnail"];
  const image = path.reduce<unknown>((node, key) => (isObject(node) ? node[key] : undefined), renderer);
  const first: unknown = isObject(image) && Array.isArray(image.thumbnails) ? image.thumbnails[0] : null;
  const url = isObject(first) && typeof first.url === "string" ? first.url : null;
  // YouTube sends some of these without the scheme.
  return url?.startsWith("//") ? `https:${url}` : url;
}

export function parseSearchResponse(body: unknown): SearchedVideo[] {
  const videos: SearchedVideo[] = [];
  for (const renderer of collect(body, "videoRenderer")) {
    const videoId = renderer.videoId;
    const title = text(renderer.title);
    if (typeof videoId !== "string" || !/^[\w-]{11}$/.test(videoId) || !title) continue;
    videos.push({
      videoId,
      title,
      channel: text(renderer.ownerText) ?? text(renderer.longBylineText) ?? "",
      durationSeconds: parseDuration(text(renderer.lengthText)),
      views: parseViews(text(renderer.viewCountText)),
      channelAvatarUrl: avatarUrl(renderer),
    });
  }
  return videos;
}

/** Captioned videos over 20 minutes for a query, with the interface set to `lang`. */
export async function searchVideos(query: string, lang: string): Promise<SearchedVideo[]> {
  return parseSearchResponse(await innertube("search", lang, { query, params: FILTER_PARAMS }));
}
