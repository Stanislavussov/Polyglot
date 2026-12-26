/**
 * Spec — whom a reminder calls to study:
 * 1. Whoever chose the Path, or set out on it before there was a choice; not whoever studies without it.
 * 2. Only what the day still asks for, and nobody once it is done.
 * 3. The language studied last, of those still learnt.
 * 4. A short route calls as the Ascent does, until it is walked to its end.
 * 5. Without the Ascent only a route calls: a plan with none under way asks for nothing, the language of a route is found.
 */
import { describe, expect, it } from "vitest";
import type { LearningPathState } from "../../ports/learning-path.repository.js";
import type { LearningPathDeps } from "./learning-path.service.js";
import { studyCall } from "./study-call.js";

const NOW = new Date("2026-12-26T10:00:00Z");
const NOTHING = { due: 0, repeated: 0, unlearnt: 0, learnt: 0 };

function world({
  states = [],
  words = NOTHING,
  saved = 0,
  studied = [],
}: {
  states?: Partial<LearningPathState>[];
  words?: typeof NOTHING;
  saved?: number;
  studied?: string[];
}) {
  const full = states.map((state) => ({
    lang: "en",
    minutes: 30,
    steps: [],
    practicedOn: null,
    startedOn: null,
    advisedAt: null,
    advice: null,
    ...state,
  }));
  return {
    placementRepository: {
      latest: async () => ["en", "de"].map((lang) => ({ lang, from: null, to: "A1", takenAt: NOW })),
    },
    learningPathRepository: { list: async () => full },
    progressRepository: { listActivityEvents: async () => [] },
    vocabularyRepository: {
      countForDay: async () => words,
      countAddedBetween: async () => saved,
      listStudied: async (_: number, __: object, lang: string) => ({
        saved: lang === "en" ? studied.map((day) => ({ word: "ridge", at: new Date(`${day}T09:00:00Z`) })) : [],
        answered: [],
      }),
    },
    pathJournalRepository: { between: async () => [] },
    userRepository: { getLanguageLevels: async () => [] },
  } as unknown as LearningPathDeps;
}

const settings = (learnsByPath: boolean | null, learningLangs = ["en", "de"]) => ({
  timezone: "UTC",
  interfaceLang: "ru",
  learningLangs,
  learnsByPath,
});
const call = (deps: LearningPathDeps, by: ReturnType<typeof settings>, ascent?: boolean) =>
  studyCall(deps, 1, by, { scenes: true, ascent, now: NOW });

describe("the call to study", () => {
  it("goes to whoever chose the Path or set out on it", async () => {
    expect(await call(world({}), settings(false))).toBeNull();
    expect(await call(world({}), settings(null))).toBeNull();
    expect((await call(world({}), settings(true)))?.lang).toBe("en");
    expect((await call(world({ states: [{ startedOn: "2026-12-20" }] }), settings(null)))?.lang).toBe("en");
  });

  it("lists what is left, with the scene of the day", async () => {
    const found = await call(world({ words: { ...NOTHING, unlearnt: 5, learnt: 0 }, saved: 5 }), settings(true));
    expect(found?.tasks.map(({ id }) => id)).toEqual(["learn", "practice"]);
    expect(found?.scene).toEqual(expect.any(String));
  });

  it("is silent once the day is done", async () => {
    const done = { words: { ...NOTHING, learnt: 5 }, saved: 5, states: [{ practicedOn: "2026-12-26" }] };
    expect(await call(world(done), settings(true))).toBeNull();
  });

  it("goes on through a short route and stops at its end", async () => {
    const states = [{ shortDays: 7, shortFrom: "2026-12-10" }];
    const studied = ["10", "11", "12", "15", "16", "17", "18"].map((day) => `2026-12-${day}`);
    expect(await call(world({ states, studied: studied.slice(1) }), settings(true))).not.toBeNull();
    expect(await call(world({ states, studied }), settings(true))).toBeNull();
    // Days of one language do not walk the route of another.
    const german = states.map((state) => ({ ...state, lang: "de" }));
    expect((await call(world({ states: german, studied }), settings(true, ["de"])))?.lang).toBe("de");
  });

  it("calls only to a route whoever does not have the Ascent", async () => {
    expect(await call(world({ states: [{ startedOn: "2026-12-20" }] }), settings(true), false)).toBeNull();
    const states = [{ startedOn: "2026-12-20" }, { lang: "de", shortDays: 7, shortFrom: "2026-12-25" }];
    expect((await call(world({ states }), settings(true), false))?.lang).toBe("de");
  });

  it("speaks of the language studied last, unless it is no longer learnt", async () => {
    const states = [{ startedOn: "2026-12-20" }, { lang: "de", startedOn: "2026-12-25" }];
    expect((await call(world({ states }), settings(true)))?.lang).toBe("de");
    expect((await call(world({ states }), settings(true, ["en"])))?.lang).toBe("en");
  });
});
