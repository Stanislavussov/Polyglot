/**
 * Spec — the first words a newcomer plays with, inside onboarding:
 *
 * 1. Any two of our languages at any level give a full round: three words to recognise, two of the same to spell.
 * 2. The words are of the learner's level, single and short; none is spelled like its own translation.
 * 3. Every order has exactly one right option of three.
 * 4. The monster is full only when it has had every word; one missed comes back once.
 * 5. Several languages take turns; a language with no words of ours is left out, and none at all gives nothing.
 * 6. None of it is a review: the words are seconds old.
 */
import { describe, expect, it } from "vitest";
import { CEFR_LEVELS } from "../../shared/cefr.js";
import { getSupportedLangs } from "../i18n/i18n.js";
import { starterWords } from "../starter-words/starter-words.js";
import { feedFinished, playFeed } from "../word-feed/session.js";
import { isPhrase } from "../word-snake/items.js";
import { snakeItemLang } from "../word-snake/session.js";
import { dealFirstWords, FIRST_WORDS, FIRST_WORDS_SPELLED } from "./first-words.js";

const deal = (nativeLang: string, learningLangs: string[], level = "A1") =>
  dealFirstWords({
    nativeLang,
    learningLangs,
    levels: learningLangs.map((languageCode) => ({ languageCode, proficiencyLevel: level })),
    seed: "7",
  });

const dealt = (...args: Parameters<typeof deal>) => {
  const words = deal(...args);
  if (!words) throw new Error("nothing was dealt");
  return words;
};

describe("the first words of a newcomer", () => {
  it("deals a full round for every pair of languages at every level", () => {
    const langs = getSupportedLangs();
    for (const level of CEFR_LEVELS) {
      for (const lang of langs) {
        const native = lang === "en" ? "ru" : "en";
        for (const [learning, own] of [
          [lang, native],
          [native, lang],
        ] as const) {
          const name = `${own} learns ${learning} at ${level}`;
          const { feed, snake } = dealt(own, [learning], level);
          const known = new Set(starterWords(level, learning, own).map(({ id }) => id));

          expect(feed.items, name).toHaveLength(FIRST_WORDS);
          expect(snake.items, name).toHaveLength(FIRST_WORDS_SPELLED);
          expect(snake.board, name).not.toBeNull();
          for (const item of feed.items) {
            expect(known.has(item.starterId ?? ""), name).toBe(true);
            expect(isPhrase(item.answer), item.answer).toBe(false);
            expect(item.answer.toLowerCase(), name).not.toBe(item.clue.toLowerCase());
            expect(item.options, name).toHaveLength(3);
            expect(
              item.options.filter(({ text }) => text === item.answer),
              name,
            ).toHaveLength(1);
            expect(item.options[item.right]?.text, name).toBe(item.answer);
          }
          const fed = new Set(feed.items.map(({ starterId }) => starterId));
          expect(
            snake.items.every(({ starterId }) => fed.has(starterId)),
            name,
          ).toBe(true);
        }
      }
    }
  });

  it("feeds the monster every word, and brings a missed one back once", () => {
    let { feed } = dealt("ru", ["de"]);
    const wrong = (feed.items[0]?.right ?? 0) === 0 ? 1 : 0;

    feed = playFeed(feed, wrong).session;
    while (!feedFinished(feed)) feed = playFeed(feed, feed.items[feed.index]?.right ?? 0).session;

    expect(feed.results).toEqual(["missed", "fed", "fed", "fed"]);
  });

  it("takes several languages in turn, each word marked with its own", () => {
    const { feed, snake } = dealt("ru", ["de", "cs"]);

    expect(feed.items.map(({ lang }) => lang)).toEqual(["de", "cs", "de"]);
    expect(new Set(snake.items.map((item) => snakeItemLang(snake, item))).size).toBeGreaterThan(0);
    expect(snake.items.every((item) => item.lang === "de" || item.lang === "cs")).toBe(true);
  });

  it("marks no word as due", () => {
    const { feed, snake } = dealt("ru", ["de"]);

    expect([...feed.items, ...snake.items].some(({ due }) => due)).toBe(false);
  });

  it("gives nothing when no studied language has words of ours", () => {
    expect(deal("ru", ["xx"])).toBeNull();
    expect(deal("ru", [])).toBeNull();
    expect(dealt("ru", ["xx", "de"]).feed.items.every(({ lang }) => lang === "de")).toBe(true);
  });
});
