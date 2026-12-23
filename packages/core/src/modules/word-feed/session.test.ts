/**
 * Spec — the rules of "Feed the monster":
 *
 * 1. A level is passed the moment the monster is full: it has eaten as many words as the level asks for.
 * 2. A wrong option, or the right one hitting the ground, costs a life and the run; the third miss ends the level hungry.
 * 3. A passed level gives a star per life left, a failed one none; nothing can be played after either.
 * 4. A higher level asks for more words and starts faster, both up to a limit.
 * 5. However few words are dealt, a level can be passed with every miss the lives allow.
 * 6. Every word eaten makes the next one fall faster, down to a floor.
 */
import { describe, expect, it } from "vitest";
import {
  createFeedSession,
  FEED_LIVES,
  type FeedItem,
  feedFallSeconds,
  feedFinished,
  feedStars,
  feedWon,
  playFeed,
} from "./session.js";

const item = (n: number): FeedItem => ({
  entryId: n,
  answer: `word${n}`,
  clue: `слово${n}`,
  lang: "en",
  due: true,
  options: [0, 1, 2].map((i) => ({ text: `word${n + i}`, meaning: `слово${n + i}`, lang: "en" })),
  right: 0,
});
const game = (count = 20, level = 1) =>
  createFeedSession(
    Array.from({ length: count }, (_, i) => item(i)),
    level,
  );
const feed = (choices: (number | null)[], start = game()) => choices.reduce((s, c) => playFeed(s, c).session, start);
const fed = (count: number) => Array<number>(count).fill(0);

describe("playFeed", () => {
  it("passes the level with the word that fills the monster up, a star per life left", () => {
    const { goal } = game();
    expect(feedFinished(feed(fed(goal - 1)))).toBe(false);
    const clean = feed(fed(goal));
    expect([feedFinished(clean), feedWon(clean), feedStars(clean)]).toEqual([true, true, 3]);
    expect(playFeed(clean, 0)).toEqual({ session: clean, event: null });
    expect(feedStars(feed([1, null, ...fed(goal)]))).toBe(1);
  });

  it("takes a life and the run for a wrong option and for a late one", () => {
    expect(feed([0, 0, 1])).toMatchObject({ lives: FEED_LIVES - 1, streak: 0, results: ["fed", "fed", "missed"] });
    expect(playFeed(game(), null)).toMatchObject({ session: { lives: FEED_LIVES - 1 }, event: { type: "missed" } });
  });

  it("ends hungry and without stars on the third miss", () => {
    const dead = feed([0, 1, 1, 1]);
    expect([feedFinished(dead), feedWon(dead), feedStars(dead)]).toEqual([true, false, 0]);
    expect(playFeed(dead, 0)).toEqual({ session: dead, event: null });
  });

  it("asks for more and starts faster on higher levels, up to a limit", () => {
    expect(game(15, 2).goal).toBeGreaterThan(game(15, 1).goal);
    expect(feedFallSeconds(game(15, 2))).toBeLessThan(feedFallSeconds(game(15, 1)));
    expect(game(15, 500).goal).toBe(game(15, 50).goal);
    expect(feedFallSeconds(game(15, 500))).toBe(feedFallSeconds(game(15, 50)));
  });

  it("can be passed with two misses however few words were dealt", () => {
    for (const count of [3, 4, 9, 15])
      for (const level of [1, 5, 50]) {
        const start = game(count, level);
        expect(feedWon(feed([1, 1, ...fed(start.goal)], start))).toBe(true);
      }
    expect(game(1).goal).toBe(1);
  });

  it("falls faster with every word eaten, not without end", () => {
    expect(feedFallSeconds(feed([0]))).toBeLessThan(feedFallSeconds(game()));
    expect(feedFallSeconds(feed([1]))).toBe(feedFallSeconds(game()));
    expect(feedFallSeconds(feed(fed(11), game(15, 50)))).toBeGreaterThanOrEqual(4.5);
  });
});
