/** From what a person pastes to a channel's id: its address, its @name, or a video of it. */
import { asObject, INNERTUBE_TIMEOUT_MS, InnertubeError, innertube } from "./innertube.js";
import { extractVideoId } from "./url-parser.js";

const SITE = "https://www.youtube.com";
const CHANNEL_ID = /^UC[\w-]{22}$/;

/** The channel's page on youtube.com; null when the text is not one. Nothing else is ever asked of YouTube. */
export function channelPageUrl(text: string): string | null {
  const typed = text.trim();
  if (/^@[^\s/?#]+$/.test(typed)) return `${SITE}/${typed}`;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`);
  } catch {
    return null;
  }
  if (!/^(www\.|m\.)?youtube\.com$/.test(url.hostname)) return null;
  const page = url.pathname.match(/^\/(@[^/]+|(?:channel|c|user)\/[^/]+)/)?.[1];
  return page ? `${SITE}/${page}` : null;
}

/** Null for a video that is gone, private or never was. */
async function pageOfVideo(videoId: string): Promise<string | null> {
  const response = await fetch(`${SITE}/oembed?format=json&url=${SITE}/watch?v=${videoId}`, {
    signal: AbortSignal.timeout(INNERTUBE_TIMEOUT_MS),
  });
  if (response.status >= 500 || response.status === 429) throw new Error(`YouTube oembed failed: ${response.status}`);
  if (!response.ok) return null;
  const { author_url: author } = asObject(await response.json());
  return typeof author === "string" ? channelPageUrl(author) : null;
}

export async function resolveChannelId(text: string): Promise<string | null> {
  const videoId = extractVideoId(text);
  const page = videoId ? await pageOfVideo(videoId) : channelPageUrl(text);
  if (!page) return null;
  try {
    const answer = asObject(await innertube("navigation/resolve_url", "en", { url: page }));
    const { browseId } = asObject(asObject(answer.endpoint).browseEndpoint);
    return typeof browseId === "string" && CHANNEL_ID.test(browseId) ? browseId : null;
  } catch (error) {
    if (error instanceof InnertubeError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
}
