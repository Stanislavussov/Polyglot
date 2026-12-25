/**
 * Spec — opening a video "in the app if there is one, else on the site":
 *
 * 1. Android gets an intent link to the YouTube app that falls back to the site when the
 *    app is missing; it opens in place, since an intent in a new tab leaves a blank tab.
 * 2. Everywhere else the plain https link opens in a new tab: iOS hands it to the app by
 *    itself when the app is installed, desktop opens the site.
 * 3. A link that is not a recognisable YouTube video stays as it is.
 * 4. A moment of the video opens at that second on every platform, the site fallback included.
 */
import { describe, expect, it } from "vitest";
import { youtubeLink } from "./youtube-link";

const URL_ = "https://www.youtube.com/watch?v=Lfoai_nP7lc";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1";
const DESKTOP = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";

describe("youtubeLink", () => {
  it("opens the app on Android, falling back to the site, in place", () => {
    expect(youtubeLink(URL_, ANDROID)).toEqual({
      href: `intent://www.youtube.com/watch?v=Lfoai_nP7lc#Intent;scheme=https;package=com.google.android.youtube;S.browser_fallback_url=${encodeURIComponent(URL_)};end`,
      newTab: false,
    });
  });

  it("keeps the https link in a new tab on iOS and desktop", () => {
    expect(youtubeLink(URL_, IPHONE)).toEqual({ href: URL_, newTab: true });
    expect(youtubeLink(URL_, DESKTOP)).toEqual({ href: URL_, newTab: true });
  });

  it("reads short youtu.be links too", () => {
    expect(youtubeLink("https://youtu.be/Lfoai_nP7lc", ANDROID).href).toContain("watch?v=Lfoai_nP7lc#Intent");
  });

  it("opens at a moment of the video, in the app and on the site", () => {
    const at = `${URL_}&t=58s`;
    expect(youtubeLink(URL_, IPHONE, 58)).toEqual({ href: at, newTab: true });
    expect(youtubeLink(URL_, ANDROID, 58).href).toContain("watch?v=Lfoai_nP7lc&t=58s#Intent");
    expect(youtubeLink(URL_, ANDROID, 58).href).toContain(encodeURIComponent(at));
  });

  it("leaves a link that is not a YouTube video alone", () => {
    expect(youtubeLink("https://example.com/watch?v=x", ANDROID)).toEqual({
      href: "https://example.com/watch?v=x",
      newTab: true,
    });
  });
});
