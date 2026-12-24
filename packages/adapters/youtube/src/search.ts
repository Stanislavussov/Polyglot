/**
 * YouTube search via the web client's internal `youtubei/v1/search` endpoint — the one
 * youtube.com itself calls, so it needs no API key. Its response is undocumented: the
 * parser walks it defensively and skips anything that is not a plain video.
 */

import type { SearchedVideo } from "./types.js";

const SEARCH_URL = "https://www.youtube.com/youtubei/v1/search?prettyPrint=false";
const CLIENT_VERSION = "2.20250101.00.00";
// Protobuf search filter: type = video, duration = over 20 min, has subtitles/CC. Without
// the subtitle filter most hits have no captions and their extraction fails.
const FILTER_PARAMS = "EgYQARgCKAE=";
const TIMEOUT_MS = 8000;

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | null {
  if (!isObject(value)) return null;
  if (typeof value.simpleText === "string") return value.simpleText;
  if (Array.isArray(value.runs)) {
    const joined = value.runs.map((run) => (isObject(run) && typeof run.text === "string" ? run.text : "")).join("");
    return joined || null;
  }
  return null;
}

/** "12:34" / "1:02:03" → seconds; null for anything else ("LIVE", missing). */
export function parseDuration(label: string | null): number | null {
  if (!label || !/^\d+(:\d{2}){1,2}$/.test(label)) return null;
  return label.split(":").reduce((total, part) => total * 60 + Number.parseInt(part, 10), 0);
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

function collectVideoRenderers(node: unknown, out: Json[]): void {
  if (Array.isArray(node)) {
    for (const item of node) collectVideoRenderers(item, out);
    return;
  }
  if (!isObject(node)) return;
  for (const [key, value] of Object.entries(node)) {
    if (key === "videoRenderer" && isObject(value)) out.push(value);
    else collectVideoRenderers(value, out);
  }
}

export function parseSearchResponse(body: unknown): SearchedVideo[] {
  const renderers: Json[] = [];
  collectVideoRenderers(body, renderers);
  const videos: SearchedVideo[] = [];
  for (const renderer of renderers) {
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
  const response = await fetch(SEARCH_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      context: { client: { clientName: "WEB", clientVersion: CLIENT_VERSION, hl: lang } },
      query,
      params: FILTER_PARAMS,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`YouTube search failed: ${response.status}`);
  return parseSearchResponse(await response.json());
}
