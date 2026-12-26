/**
 * What the button of a finished day opens.
 * 1. Anything that begins by itself: a game, an activity, or the day's scene when the plan has one.
 * 2. Only what the learner may open now: nothing kept to testers, sold with a dearer plan or in no menu.
 * 3. What is in English alone, only on a plan for English.
 * 4. Never the children's section, nor a page that may be empty: own mistakes, saved videos and articles.
 * 5. Not the one opened last, unless it is the only one.
 */
import type { FeatureState } from "@polyglot/core/paid-features";
import { describe, expect, it } from "vitest";
import { type Draw, randomActivity } from "./random-activity";

const draw = (over: Partial<Draw> = {}): Draw => ({ lang: "en", scene: null, access: () => "ok", last: null, ...over });

/** Everything that can come up. */
const pool = (from: Draw) => [...new Set(Array.from({ length: 200 }, (_, i) => randomActivity(from, i / 200)))].sort();

describe("a random activity", () => {
  it("is a game, an activity or the scene", () => {
    const all = pool(draw({ scene: "/path/?lang=en&skill=B1.1.1" }));
    expect(all).toEqual(expect.arrayContaining(["/learn/snake/", "/learn/grammar/", "/path/?lang=en&skill=B1.1.1"]));
    expect(pool(draw()).filter((href) => href.startsWith("/path/"))).toEqual([]);
  });

  it("is one the learner may open", () => {
    const states: Record<string, FeatureState> = { snake: "off", grammar: "locked" };
    const all = pool(draw({ access: (page) => states[page] ?? "ok" }));
    expect(all).not.toContain("/learn/snake/");
    expect(all).not.toContain("/learn/grammar/");
    expect(all).not.toContain("/learn/talk/");
    expect(all).toContain("/learn/feed/");
  });

  it("is in the language of the plan", () => {
    expect(pool(draw())).toContain("/learn/run/");
    expect(pool(draw({ lang: "de" }))).not.toContain("/learn/run/");
  });

  it("is neither for children nor possibly empty", () => {
    for (const page of ["kids", "mistakes", "videos", "articles"])
      expect(pool(draw())).not.toContain(`/learn/${page}/`);
  });

  it("is another one than the last", () => {
    expect(pool(draw({ last: "/learn/snake/" }))).not.toContain("/learn/snake/");
    const onlySnake = draw({ access: (page) => (page === "snake" ? "ok" : "off"), last: "/learn/snake/" });
    expect(pool(onlySnake)).toEqual(["/learn/snake/"]);
  });

  it("is words to choose from when nothing else is open", () => {
    expect(pool(draw({ access: () => "off" }))).toEqual(["/learn/pick/"]);
  });
});
