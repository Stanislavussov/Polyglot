import { describe, expect, it } from "vitest";
import { parseChannelPage, parseFeed } from "../channel.js";

/** Trimmed from a real channel's feed and its "Videos" tab (2026-12-25). */
const FEED = `<feed><title>Videos</title><entry><id>yt:video:X9jXjZtGXW0</id><yt:videoId>X9jXjZtGXW0</yt:videoId>
<title>JARMARK</title><published>2026-12-20T17:18:21+00:00</published>
<media:community><media:statistics views="1979802"/></media:community></entry></feed>`;

const card = (contentId: string, content: string, badge: string) => ({
  richItemRenderer: {
    content: {
      lockupViewModel: {
        contentId,
        contentImage: {
          thumbnailViewModel: { overlays: [{ badges: [{ thumbnailBadgeViewModel: { text: badge } }] }] },
        },
        metadata: { lockupMetadataViewModel: { title: { content } } },
      },
    },
  },
});

const PAGE = {
  metadata: {
    channelMetadataRenderer: {
      title: "Książulo",
      description: "Testy jedzenia",
      avatar: { thumbnails: [{ url: "https://yt3.googleusercontent.com/abc=s900-c-k-c0x00ffffff-no-rj" }] },
    },
  },
  contents: [
    card("X9jXjZtGXW0", "JARMARK", "43:49"),
    card("VkP06gOAjkU", "LIVE NOW", "LIVE"),
    card("broken", "No id", "1:00"),
  ],
};

describe("a YouTube channel", () => {
  it("joins the tab's titles and lengths with the feed's views and dates", () => {
    expect(parseChannelPage(PAGE, parseFeed(FEED))).toEqual({
      name: "Książulo",
      description: "Testy jedzenia",
      avatarUrl: "https://yt3.googleusercontent.com/abc=s176-c-k-c0x00ffffff-no-rj",
      videos: [
        {
          videoId: "X9jXjZtGXW0",
          title: "JARMARK",
          durationSeconds: 2629,
          views: 1979802,
          publishedAt: new Date("2026-12-20T17:18:21Z"),
        },
        { videoId: "VkP06gOAjkU", title: "LIVE NOW", durationSeconds: null, views: null, publishedAt: null },
      ],
    });
  });

  it("survives an answer of another shape", () => {
    expect(parseChannelPage({ unexpected: [1, null] }, parseFeed("<html>"))).toEqual({
      name: "",
      description: "",
      avatarUrl: null,
      videos: [],
    });
  });
});
