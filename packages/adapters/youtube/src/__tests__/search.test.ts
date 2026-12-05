import { describe, expect, it } from "vitest";
import { parseDuration, parseSearchResponse } from "../search.js";

/** Trimmed from a real `youtubei/v1/search` response: one video, one shelf, one channel card. */
const RESPONSE = {
  contents: {
    twoColumnSearchResultsRenderer: {
      primaryContents: {
        sectionListRenderer: {
          contents: [
            {
              itemSectionRenderer: {
                contents: [
                  { channelRenderer: { channelId: "UC123" } },
                  {
                    videoRenderer: {
                      videoId: "Lfoai_nP7lc",
                      title: { runs: [{ text: "How Important Is " }, { text: "Money to You?" }] },
                      ownerText: { runs: [{ text: "Easy German" }] },
                      lengthText: { simpleText: "12:05" },
                    },
                  },
                  {
                    shelfRenderer: {
                      content: {
                        verticalListRenderer: {
                          items: [
                            {
                              videoRenderer: {
                                videoId: "Qo_kusD5oQ4",
                                title: { simpleText: "Münster" },
                                longBylineText: { runs: [{ text: "Easy German" }] },
                              },
                            },
                          ],
                        },
                      },
                    },
                  },
                  { videoRenderer: { videoId: "broken", title: { simpleText: "No valid id" } } },
                ],
              },
            },
          ],
        },
      },
    },
  },
};

describe("parseSearchResponse", () => {
  it("reads every video, wherever it is nested, and skips anything malformed", () => {
    expect(parseSearchResponse(RESPONSE)).toEqual([
      { videoId: "Lfoai_nP7lc", title: "How Important Is Money to You?", channel: "Easy German", durationSeconds: 725 },
      { videoId: "Qo_kusD5oQ4", title: "Münster", channel: "Easy German", durationSeconds: null },
    ]);
  });

  it("returns nothing for an unexpected shape", () => {
    expect(parseSearchResponse(null)).toEqual([]);
    expect(parseSearchResponse({ error: { code: 400 } })).toEqual([]);
  });
});

describe("parseDuration", () => {
  it("reads m:ss and h:mm:ss, and nothing else", () => {
    expect(parseDuration("4:07")).toBe(247);
    expect(parseDuration("1:02:03")).toBe(3723);
    expect(parseDuration("LIVE")).toBeNull();
    expect(parseDuration(null)).toBeNull();
  });
});
