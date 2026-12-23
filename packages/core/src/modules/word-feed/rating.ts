import type { FeedResult } from "./session.js";

/** What a played word tells the review schedule. The browser sends a "fed" only for a due word (`FeedItem.due`). */
export const FEED_REVIEW_RATING = { fed: "good", missed: "again" } as const satisfies Record<FeedResult, string>;
