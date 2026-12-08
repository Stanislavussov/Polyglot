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
 * hands the https link to the app on its own (a universal link).
 */
export function youtubeLink(url: string, userAgent: string): { href: string; newTab: boolean } {
  const id = videoId(url);
  if (!id || !/Android/i.test(userAgent)) return { href: url, newTab: true };
  const site = `https://www.youtube.com/watch?v=${id}`;
  return {
    href: `intent://www.youtube.com/watch?v=${id}#Intent;scheme=https;package=com.google.android.youtube;S.browser_fallback_url=${encodeURIComponent(site)};end`,
    newTab: false,
  };
}
