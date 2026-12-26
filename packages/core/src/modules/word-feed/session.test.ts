/**
 * Spec — the rules of "Feed the monster":
 *
 * 1. A level is passed the moment the monster is full: it has eaten as many words as the level asks for.
 * 2. A wrong option, or the right one hitting the ground, costs a star and the run, never the game: a level passed with
 *    any number of misses gives at least one star, a failed one none.
 * 3. A missed word is asked once more after the dealt ones, no longer as a due one: its schedule has had its answer.
 *    The level ends hungry only when these run out too. Nothing can be played after either end.
 * 4. Whoever knows six words in ten usually passes, on the highest level too.
 * 5. With three lives, the learner's own choice, the third miss ends the level hungry.
 * 6. A higher level asks for more words and starts faster, both up to a limit.
 * 7. However few words are dealt, a level can be passed with every miss the three lives allow.
 * 8. Every word eaten makes the next one fall faster, down to a floor.
 */
import { describe, expect, it } from "vitest";
import { seededRandom } from "../word-snake/board.js";
import { FEED_ITEMS_PER_GAME } from "./service.js";
import {
  createFeedSession,
  FEED_STARS,
  type FeedItem,
  feedFallSeconds,
  feedFinished,
  feedStars,
  feedStarsLeft,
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
const game = (count = 20, level = 1, threeLives = false) =>
  createFeedSession(
    Array.from({ length: count }, (_, i) => item(i)),
    level,
    threeLives,
  );
const feed = (choices: (number | null)[], start = game()) => choices.reduce((s, c) => playFeed(s, c).session, start);
const fed = (count: number) => Array<number>(count).fill(0);
/** How often a learner who names this share of the words, a returned one no better, fills the monster. */
function passRate(knows: number, level: number, threeLives = false): number {
  const rng = seededRandom("feed");
  const rounds = 2000;
  let passed = 0;
  for (let i = 0; i < rounds; i++) {
    let session = game(FEED_ITEMS_PER_GAME, level, threeLives);
    while (!feedFinished(session)) session = playFeed(session, rng() < knows ? 0 : 1).session;
    if (feedWon(session)) passed++;
  }
  return passed / rounds;
}

describe("playFeed", () => {
  it("passes the level with the word that fills the monster up, a star less for each miss", () => {
    const { goal } = game();
    expect(feedFinished(feed(fed(goal - 1)))).toBe(false);
    const clean = feed(fed(goal));
    expect([feedFinished(clean), feedWon(clean), feedStars(clean)]).toEqual([true, true, FEED_STARS]);
    expect(playFeed(clean, 0)).toEqual({ session: clean, event: null });
    expect(feedStars(feed([1, ...fed(goal)]))).toBe(2);
    expect(feedStars(feed([1, null, ...fed(goal)]))).toBe(1);
  });

  it("takes a star and the run for a wrong option and for a late one", () => {
    const missed = feed([0, 0, 1]);
    expect(missed).toMatchObject({ streak: 0, results: ["fed", "fed", "missed"] });
    expect([feedStarsLeft(missed), feedStars(missed)]).toEqual([FEED_STARS - 1, 0]);
    const late = playFeed(game(), null);
    expect([late.event?.type, feedStarsLeft(late.session)]).toEqual(["missed", FEED_STARS - 1]);
  });

  it("goes on after any number of misses and still gives a star for a full monster", () => {
    const start = game(15);
    const five = feed([1, 1, null, 1, 1], start);
    expect([feedFinished(five), feedStarsLeft(five)]).toEqual([false, 1]);
    const full = feed(fed(start.goal), five);
    expect([feedWon(full), feedStars(full)]).toEqual([true, 1]);
  });

  it("asks a missed word once more after the dealt ones, and ends hungry when these run out", () => {
    const dealt = game(4);
    const missed = feed([0, 1, 1, null], dealt);
    expect(feedFinished(missed)).toBe(false);
    expect(missed.items.slice(4).map(({ entryId, due, returned }) => [entryId, due, returned])).toEqual([
      [1, false, true],
      [2, false, true],
      [3, false, true],
    ]);
    const hungry = feed([1, 1, 1], missed);
    expect(hungry.items).toHaveLength(7);
    expect([feedFinished(hungry), feedWon(hungry), feedStars(hungry)]).toEqual([true, false, 0]);
    expect(playFeed(hungry, 0)).toEqual({ session: hungry, event: null });
  });

  it("is usually passed by whoever knows six words in ten, on every level", () => {
    for (const level of [1, 3, 5, 50]) expect(passRate(0.6, level), `level ${level}`).toBeGreaterThan(0.5);
    expect(passRate(0.6, 1)).toBeGreaterThan(0.9);
  });

  it("ends hungry and without stars on the third miss when played with three lives", () => {
    const start = game(15, 1, true);
    const two = feed([0, 1, null], start);
    expect([feedFinished(two), feedStarsLeft(two)]).toEqual([false, 1]);
    const dead = feed([1], two);
    expect([feedFinished(dead), feedWon(dead), feedStars(dead), feedStarsLeft(dead)]).toEqual([true, false, 0, 0]);
    expect(playFeed(dead, 0)).toEqual({ session: dead, event: null });
    expect(feedStars(feed(fed(start.goal), two))).toBe(1);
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
        const start = game(count, level, true);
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
