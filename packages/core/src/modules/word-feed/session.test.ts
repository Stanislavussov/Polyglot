/**
 * Spec — the rules of "Feed the monster":
 *
 * 1. The right option feeds the monster and scores; a run of right ones scores more, up to a ceiling.
 * 2. A wrong option, or the right one hitting the ground, costs a life and the run.
 * 3. The game ends with the last word or the last life, and nothing can be played after that.
 * 4. Every word eaten makes the next one fall faster, down to a floor.
 */
import { describe, expect, it } from "vitest";
import { createFeedSession, FEED_LIVES, type FeedItem, feedFallSeconds, feedFinished, playFeed } from "./session.js";

const item = (n: number): FeedItem => ({
  entryId: n,
  answer: `word${n}`,
  clue: `слово${n}`,
  lang: "en",
  due: true,
  options: [0, 1, 2].map((i) => ({ text: `word${n + i}`, meaning: `слово${n + i}`, lang: "en" })),
  right: 0,
});
const game = (count = 20) => createFeedSession(Array.from({ length: count }, (_, i) => item(i)));
const feed = (choices: (number | null)[], start = game()) => choices.reduce((s, c) => playFeed(s, c).session, start);

describe("playFeed", () => {
  it("scores right answers, more in a run, and never past the ceiling", () => {
    expect(feed([0]).score).toBe(10);
    expect(feed([0, 0, 0]).score).toBe(40);
    const long = feed(Array(19).fill(0));
    expect(playFeed(long, 0).event?.points).toBe(50);
  });

  it("takes a life and the run for a wrong option and for a late one", () => {
    expect(feed([0, 0, 1])).toMatchObject({
      lives: FEED_LIVES - 1,
      streak: 0,
      bestStreak: 2,
      results: ["fed", "fed", "missed"],
    });
    expect(playFeed(game(), null)).toMatchObject({
      session: { lives: FEED_LIVES - 1 },
      event: { type: "missed", points: 0 },
    });
  });

  it("ends with the last life or the last word", () => {
    const dead = feed([1, 1, 1]);
    expect(feedFinished(dead)).toBe(true);
    expect(playFeed(dead, 0)).toEqual({ session: dead, event: null });
    expect(feedFinished(feed([0, 1], game(2)))).toBe(true);
    expect(feedFinished(feed([0], game(2)))).toBe(false);
  });

  it("falls faster with every word eaten, not without end", () => {
    expect(feedFallSeconds(feed([0]))).toBeLessThan(feedFallSeconds(game()));
    expect(feedFallSeconds(feed([1]))).toBe(feedFallSeconds(game()));
    expect(feedFallSeconds(feed(Array(19).fill(0)))).toBeGreaterThanOrEqual(4.5);
  });
});
