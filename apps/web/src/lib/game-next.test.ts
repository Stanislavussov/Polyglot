/**
 * Spec — the one next step after a game:
 *
 * 1. A game opened from the day's plan leads back to it, whatever else could be offered.
 * 2. Missed words lead to the game where they will be dealt: from the snake and from "Explain it" to the monster, from the
 *    monster to the snake. Not where that game is closed to this learner.
 * 3. Otherwise another game that is open to them: never the one just played, nor one behind a plan. One not finished yet on
 *    this device comes first, then the one finished longest ago.
 * 4. An English-only game is offered after a game in English or in all languages, and only to who learns English.
 *    Reached from a finished day of the plan, it leads to a game in the same language, until another one is picked.
 * 5. With nothing else open there is no step.
 * 6. A finished game goes to the end of the list; without a storage nothing breaks.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gameNext, noteFinished } from "./game-next";
import type { GamePage, LearnFeatures } from "./learn-modes";

const features = (over: Partial<Record<string, "off" | "locked">> = {}, english = true): LearnFeatures => ({
  english,
  access: (page) => over[page] ?? "ok",
});
const after = (game: GamePage, over: Partial<Parameters<typeof gameNext>[0]> = {}) => {
  const next = gameNext({
    game,
    language: "de",
    fromPlan: false,
    missed: false,
    features: features(),
    finished: [],
    ...over,
  });
  return next && [next.kind, next.href];
};

describe("gameNext", () => {
  it("leads back to the plan it was opened from, before anything else", () => {
    expect(after("snake", { fromPlan: true, missed: true })).toEqual(["plan", "/path/"]);
  });

  it.each([
    ["snake", "/learn/feed/"],
    ["feed", "/learn/snake/"],
    ["explain", "/learn/feed/"],
  ] as const)("takes the words missed in %s to %s", (game, href) => {
    expect(after(game, { missed: true })).toEqual(["words", href]);
  });

  it.each(["off", "locked"] as const)("offers another game when the one for the missed words is %s", (state) => {
    expect(after("snake", { missed: true, features: features({ feed: state }) })).toEqual(["other", "/learn/explain/"]);
  });

  it("offers a game not finished yet, then the one finished longest ago, never the same one", () => {
    expect(after("snake")).toEqual(["other", "/learn/feed/"]);
    expect(after("snake", { finished: ["feed", "explain"] })).toEqual(["other", "/learn/lock/"]);
    expect(after("snake", { finished: ["lock", "snake", "feed", "explain"] })).toEqual(["other", "/learn/lock/"]);
    expect(after("snake", { finished: ["explain", "snake", "feed"], features: features({ lock: "off" }) })).toEqual([
      "other",
      "/learn/explain/",
    ]);
  });

  it("offers the English games after a game in English or in all languages, to who learns it", () => {
    expect(after("snake", { language: "en" })).toEqual(["other", "/learn/run/"]);
    expect(after("snake", { language: "all" })).toEqual(["other", "/learn/run/"]);
    expect(after("snake", { language: "all", features: features({}, false) })).toEqual(["other", "/learn/feed/"]);
  });

  it("stays in the language of the plan it was reached from", () => {
    expect(after("snake", { planLang: "de" })).toEqual(["other", "/learn/feed/?lang=de"]);
    expect(after("snake", { planLang: "cs" })).toEqual(["other", "/learn/feed/"]);
    expect(after("snake", { language: "ja", finished: ["feed", "explain"] })).toEqual(["other", "/learn/feed/"]);
  });

  it("offers nothing when no other game is open", () => {
    const closed = { feed: "off", explain: "off", lock: "locked", run: "off", slope: "off", radio: "off" } as const;
    expect(after("snake", { features: features(closed) })).toBeNull();
  });
});

describe("noteFinished", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("keeps each game once, the last finished at the end", () => {
    expect(noteFinished("snake")).toEqual(["snake"]);
    noteFinished("feed");
    expect(noteFinished("snake")).toEqual(["feed", "snake"]);
  });

  it("works with an unreadable list and with no storage", () => {
    store.set("polyglot.gamesFinished", "{");
    expect(noteFinished("snake")).toEqual(["snake"]);
    vi.stubGlobal("localStorage", undefined);
    expect(noteFinished("feed")).toEqual(["feed"]);
  });
});
