import type { FeedResult } from "./session.js";

/** What a played word tells the review schedule. A right or a late answer to a word not due (`FeedItem.due`) comes as `practice` and is only logged. */
export const FEED_REVIEW_RATING = { fed: "good", missed: "again" } as const satisfies Record<FeedResult, string>;
