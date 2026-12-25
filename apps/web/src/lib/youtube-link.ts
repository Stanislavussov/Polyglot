const VIDEO_ID = /^[\w-]{11}$/;

function videoId(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const host = parsed.hostname.replace(/^(www|m)\./, "");
  const id =
    host === "youtu.be" ? parsed.pathname.slice(1) : host === "youtube.com" ? parsed.searchParams.get("v") : null;
  return id && VIDEO_ID.test(id) ? id : null;
}

/**
 * The YouTube app when it is installed, the site otherwise. Android needs an intent link:
 * Chrome opens a plain youtube.com link in the browser even with the app installed. iOS
 * hands the https link to the app on its own (a universal link). `at`: the second to start from.
 */
export function youtubeLink(url: string, userAgent: string, at?: number): { href: string; newTab: boolean } {
  const id = videoId(url);
  if (!id) return { href: url, newTab: true };
  const watch = `www.youtube.com/watch?v=${id}${at === undefined ? "" : `&t=${at}s`}`;
  const site = `https://${watch}`;
  if (!/Android/i.test(userAgent)) return { href: at === undefined ? url : site, newTab: true };
  return {
    href: `intent://${watch}#Intent;scheme=https;package=com.google.android.youtube;S.browser_fallback_url=${encodeURIComponent(site)};end`,
    newTab: false,
  };
}
