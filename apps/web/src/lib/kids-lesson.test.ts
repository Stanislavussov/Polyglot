/**
 * Spec — what a kids lesson is made of:
 *
 * 1. A new letter, word or colour is shown before it is ever asked for; sentences use only what was taught before.
 * 2. Every question has its right answer among the options once, and only things of the same kind beside it.
 * 3. The same question is never asked twice in a row.
 * 4. Old things come back in every lesson: two familiar ones open it, the best known one ends it.
 * 5. In a sentence, the other half of it is never offered as a trap.
 * 6. The first lesson of a day brings something new, the others only when little waits to be repeated. After a long
 *    break the first one only repeats; after the last lesson of the course all do.
 * 6a. What was met on an earlier day is asked for, not shown again, unless it is missed.
 * 7. A missed thing is asked for again in the same lesson, a little later and with one wrong picture only.
 * 8. A lesson stays short enough for a small child.
 * 9. Later the same lessons come in writing: read a word, find a word, pairs of picture and word; last of all, letters
 *    and words to put in order.
 * 9a. Nobody is asked their age: three lessons without a miss lead to the next level, two with many misses back.
 * 10. Everything said or shown has its recording and picture in the build.
 */
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { KIDS_LESSONS, KIDS_STICKERS, kidsClips, kidsItem, kidsPictureFiles } from "./kids-content";
import {
  grown,
  KIDS_LEVELS,
  type KidsGrowth,
  type KidsStep,
  kidsSteps,
  lessonClips,
  lessonOf,
  stickerAt,
  withRetry,
} from "./kids-lesson";
import { KIDS_VOICE_LANGS, kidsLineClips } from "./kids-lines";
import type { KidsKnowledge } from "./kids-memory";
import { KIDS_GOODNIGHT, KIDS_SOUNDS, KIDS_TUNES } from "./kids-sounds";

const LONGEST_LESSON = 14;
const DAY = 100;
const RANDOMS = [() => 0, () => 0.5, () => 0.999, Math.random];
/** Taught in the lessons before this one. */
const taught = (done: number): string[] =>
  KIDS_LESSONS.slice(0, done).flatMap((lesson) => (lesson.kind === "items" ? lesson.items : []));
const knowledge = (done: number, good = 1): KidsKnowledge =>
  Object.fromEntries(taught(done).map((id, at) => [id, { good, due: at % 2 ? DAY : DAY + 3 }]));
const REVIEW = { kind: "review" } as const;
/** After so many lessons of the course, one that only repeats. */
const REVIEWED = [2, 5, 20, KIDS_LESSONS.length];
const everyLesson = RANDOMS.flatMap((random) =>
  [...KIDS_LESSONS.entries(), ...REVIEWED.map((done) => [done, REVIEW] as const)].map(([done, lesson]) => ({
    done,
    steps: kidsSteps(lesson, knowledge(done), DAY, random),
  })),
);
const asked = (step: KidsStep): [string, string[]][] => {
  if (step.type === "find") return [[step.item, step.options]];
  if (step.type === "build") return step.sentence.slots.map((id, at) => [id, step.options[at] as string[]]);
  return [];
};
const readerLessons = RANDOMS.flatMap((random) =>
  [...KIDS_LESSONS.entries(), ...REVIEWED.map((done) => [done, REVIEW] as const)].map(([done, lesson]) => ({
    done,
    steps: kidsSteps(lesson, knowledge(done), DAY, random, "spelling"),
  })),
);
const publicFile = (path: string) => fileURLToPath(new URL(`../../public/kids/${path}`, import.meta.url));

describe("kidsSteps", () => {
  it("shows a new thing before asking for it", () => {
    for (const { done, steps } of everyLesson) {
      const known = new Set(taught(done));
      for (const step of steps) {
        if (step.type === "meet") known.add(step.item);
        if (step.type === "find") expect(known, `lesson ${done}: ${step.item}`).toContain(step.item);
        if (step.type === "pairs") expect([...known], `lesson ${done}`).toEqual(expect.arrayContaining(step.cards));
      }
    }
  });

  it("puts only things met in earlier lessons into sentences", () => {
    KIDS_LESSONS.forEach((lesson, at) => {
      if (lesson.kind !== "sentences") return;
      for (const { id, slots } of lesson.sentences) expect(taught(at), id).toEqual(expect.arrayContaining([...slots]));
    });
  });

  it("offers the right answer once, among at least one other of its kind", () => {
    for (const { steps } of everyLesson) {
      for (const [answer, options] of steps.flatMap(asked)) {
        expect(options.filter((id) => id === answer)).toHaveLength(1);
        expect(options.length).toBeGreaterThanOrEqual(2);
        expect(options.length).toBeLessThanOrEqual(3);
        expect(new Set(options).size).toBe(options.length);
        expect(new Set(options.map((id) => kidsItem(id).kind)).size).toBe(1);
      }
    }
  });

  it("never asks the same thing twice in a row", () => {
    for (const { steps } of everyLesson) {
      steps.slice(1).forEach((step, at) => {
        const before = steps[at];
        if (step.type === "find" && before?.type === "find") expect(step.item).not.toBe(before.item);
        if (step.type === "build" && before?.type === "build") expect(step.sentence.id).not.toBe(before.sentence.id);
      });
    }
  });

  it("stays short and never empty", () => {
    for (const { done, steps } of everyLesson) {
      expect(steps.length, `lesson ${done}`).toBeGreaterThanOrEqual(5);
      expect(steps.length, `lesson ${done}`).toBeLessThanOrEqual(LONGEST_LESSON);
    }
  });

  it("opens with two familiar things and ends with the best known", () => {
    const later = Object.fromEntries(taught(6).map((id) => [id, { good: 2, due: DAY + 1 }]));
    const missed = { good: 0, due: 90 };
    const now = { ...later, dog: missed, cat: missed, apple: { good: 5, due: 90 } };
    const steps = kidsSteps({ kind: "items", items: ["sun", "moon", "star"] }, now, DAY);
    expect(steps.slice(0, 3).map(({ type }) => type)).toEqual(["find", "find", "meet"]);
    expect(steps.at(-1)).toMatchObject({ type: "find", item: "apple" });
    // Missed before, so only one wrong picture stands beside it.
    const again = steps.find((step) => step.type === "find" && step.item === "dog");
    expect(again?.type === "find" && again.options.length).toBe(2);
  });

  it("asks for what an unfinished lesson showed on another day, and shows it again only after a miss", () => {
    for (const level of KIDS_LEVELS) {
      const now = { cat: { good: 1, due: DAY }, dog: { good: 1, due: DAY } };
      const steps = kidsSteps({ kind: "items", items: ["cat", "dog", "fish"] }, now, DAY, () => 0.5, level);
      expect(steps.flatMap((step) => (step.type === "meet" ? [step.item] : []))).toEqual(["fish"]);
      const at = steps.findIndex((step) => step.type === "find" && step.item === "dog");
      const after = withRetry(steps, at);
      const shown = after.findIndex((step) => step.type === "meet" && step.item === "dog");
      expect(shown).toBeGreaterThan(at);
      expect(after[shown + 1]).toMatchObject({ type: "find", item: "dog" });
    }
  });

  it("does not offer the other half of a sentence", () => {
    for (const { steps } of everyLesson) {
      for (const step of steps) {
        if (step.type !== "build") continue;
        const [first, second] = step.sentence.slots;
        expect(step.options[0]).not.toContain(second);
        expect(step.options[1]).not.toContain(first);
      }
    }
  });

  it("has pairs of three pictures, two of each", () => {
    const games = everyLesson.flatMap(({ steps }) => steps).filter((step) => step.type === "pairs");
    expect(games.length).toBeGreaterThan(0);
    for (const { cards } of games) {
      expect(cards).toHaveLength(6);
      expect(new Set(cards).size).toBe(3);
    }
  });
});

describe("lessonOf", () => {
  const waiting = (count: number): KidsKnowledge =>
    Object.fromEntries(
      taught(20)
        .slice(0, count)
        .map((id) => [id, { good: 1, due: DAY }]),
    );
  const place = { next: 4, lastDay: DAY, today: 1 };

  it("brings something new in the first lesson of a day, whatever waits", () => {
    expect(lessonOf({ ...place, lastDay: DAY - 1, today: 3 }, waiting(30), DAY)).toBe(KIDS_LESSONS[4]);
    expect(lessonOf({ next: 0, lastDay: null, today: 0 }, {}, DAY)).toBe(KIDS_LESSONS[0]);
  });

  it("only repeats later in the day while much waits", () => {
    expect(lessonOf(place, waiting(6), DAY)).toEqual(REVIEW);
    expect(lessonOf(place, waiting(5), DAY)).toBe(KIDS_LESSONS[4]);
  });

  it("begins with what is known after a long break and never runs out", () => {
    expect(lessonOf({ ...place, lastDay: DAY - 10 }, waiting(3), DAY)).toEqual(REVIEW);
    expect(lessonOf({ next: KIDS_LESSONS.length, lastDay: null, today: 0 }, waiting(3), DAY)).toEqual(REVIEW);
  });
});

describe("kidsSteps in writing", () => {
  const steps = readerLessons.flatMap((lesson) => lesson.steps);

  it("stays short, and asks nothing twice in a row", () => {
    for (const { done, steps: lesson } of readerLessons) {
      expect(lesson.length, `lesson ${done}`).toBeGreaterThanOrEqual(5);
      expect(lesson.length, `lesson ${done}`).toBeLessThanOrEqual(LONGEST_LESSON);
      lesson.slice(1).forEach((step, at) => {
        const before = lesson[at];
        if (step.type === "find" && before?.type === "find") expect(step.item).not.toBe(before.item);
      });
    }
  });

  it("asks in writing for everything but letters", () => {
    const finds = steps.filter((step) => step.type === "find");
    for (const { item, cue } of finds) expect(cue === undefined, item).toBe(kidsItem(item).kind === "letter");
    expect(new Set(finds.map(({ cue }) => cue))).toEqual(new Set(["word", "picture", undefined]));
  });

  it("pairs each picture with its written word", () => {
    const games = steps.filter((step) => step.type === "pairs");
    expect(games.length).toBeGreaterThan(0);
    for (const { cards, words = [] } of games) {
      expect(words.map((at) => cards[at]).sort()).toEqual([...new Set(cards)].sort());
    }
  });

  it("gives the pieces of a short word or a whole sentence, never already in order", () => {
    const puzzles = steps.filter((step) => step.type === "arrange");
    for (const { clip, pictures, pieces, tiles } of puzzles) {
      expect([...tiles].sort()).toEqual([...pieces].sort());
      expect(tiles, clip).not.toEqual(pieces);
      if (pictures.length === 1) expect(pieces.length).toBeLessThanOrEqual(6);
    }
    expect(puzzles.map(({ pieces }) => pieces.join(" "))).toEqual(
      expect.arrayContaining(["c a t", "I see a cat and a dog"]),
    );
  });
});

describe("kidsSteps with words", () => {
  it("asks in writing, but gives nothing to spell yet", () => {
    const steps = [...KIDS_LESSONS.entries(), [20, REVIEW] as const].flatMap(([done, lesson]) =>
      kidsSteps(lesson, knowledge(done), DAY, () => 0.5, "words"),
    );
    expect(steps.some((step) => step.type === "find" && step.cue === "picture")).toBe(true);
    expect(steps.filter((step) => step.type === "arrange")).toEqual([]);
  });
});

describe("grown", () => {
  const after = (from: KidsGrowth, ...misses: number[]): KidsGrowth => misses.reduce(grown, from);
  const begun: KidsGrowth = { level: "pictures", pull: 0 };

  it("goes up after three lessons without a miss; one slip only delays it", () => {
    expect(after(begun, 0, 0)).toMatchObject({ level: "pictures" });
    expect(after(begun, 0, 0, 0)).toEqual({ level: "words", pull: 0 });
    expect(after(begun, 0, 1, 0, 0)).toMatchObject({ level: "words" });
    expect(after(begun, 0, 0, 0, 0, 0, 0)).toMatchObject({ level: "spelling" });
  });

  it("goes back after two lessons that were too hard, not after one", () => {
    expect(after({ level: "words", pull: 0 }, 3)).toMatchObject({ level: "words" });
    expect(after({ level: "words", pull: 0 }, 3, 2)).toEqual({ level: "pictures", pull: 0 });
  });

  it("saves nothing up past either end", () => {
    expect(after(begun, 5, 5, 5, 5, 0, 0, 0, 0)).toMatchObject({ level: "words" });
    expect(after({ level: "spelling", pull: 0 }, 0, 0, 0, 0, 0, 5, 5, 5, 5)).toMatchObject({ level: "words" });
  });
});

describe("withRetry", () => {
  const find = (item: string): KidsStep => ({ type: "find", item, options: ["cat", "dog", "fish"] });

  it("asks a missed thing again after two others, with one wrong picture", () => {
    const after = withRetry([find("cat"), find("dog"), find("fish"), find("dog")], 0);
    expect(after.map((step) => step.type === "find" && step.item)).toEqual(["cat", "dog", "fish", "cat", "dog"]);
    const retry = after[3];
    if (retry?.type !== "find") throw new Error("a question was expected");
    expect(retry.options).toHaveLength(2);
    expect(retry.options).toContain("cat");
  });

  it("does not put it beside the same question", () => {
    const after = withRetry([find("cat"), find("dog"), find("fish"), find("cat"), find("dog")], 0);
    expect(after.map((step) => step.type === "find" && step.item)).toEqual(["cat", "dog", "fish", "cat", "dog", "cat"]);
  });
});

describe("kids content", () => {
  it("covers the alphabet and more than a hundred words, each taught once", () => {
    const all = taught(KIDS_LESSONS.length);
    expect(all.filter((id) => kidsItem(id).kind === "letter")).toHaveLength(26);
    expect(all.filter((id) => kidsItem(id).kind === "word").length).toBeGreaterThan(100);
    expect(new Set(all).size).toBe(all.length);
  });

  it("gives a sticker nobody has seen for every lesson", () => {
    const stickers = KIDS_LESSONS.map((_, at) => stickerAt(at));
    expect(new Set(stickers).size).toBe(stickers.length);
    const words: readonly string[] = taught(KIDS_LESSONS.length);
    expect(KIDS_STICKERS.filter((name) => words.includes(name))).toEqual([]);
  });

  it("reads as plain English sentences", () => {
    const texts = KIDS_LESSONS.flatMap((l) => (l.kind === "sentences" ? l.sentences.map(({ text }) => text) : []));
    expect(texts).toEqual(
      expect.arrayContaining([
        "I see a cat and a dog.",
        "I see a red car.",
        "I like milk and bread.",
        "I see one cat.",
        "I see two dogs.",
        "The boy is happy.",
        "A fish can swim.",
      ]),
    );
    // "a apple": a word that opens with a vowel would need "an".
    expect(texts.filter((text) => /\b[Aa] [aeiou]/.test(text))).toEqual([]);
  });

  it("has a recording for everything said and a picture for everything shown", () => {
    const recorded = [...kidsClips().map(({ id }) => id), ...KIDS_SOUNDS, KIDS_GOODNIGHT];
    for (const { steps } of [...everyLesson, ...readerLessons])
      expect(recorded).toEqual(expect.arrayContaining(lessonClips(steps)));
    expect([...recorded, ...kidsLineClips()].filter((id) => !existsSync(publicFile(`audio/${id}.mp3`)))).toEqual([]);
    expect(KIDS_TUNES.filter((id) => !existsSync(publicFile(`music/${id}.mp3`)))).toEqual([]);
    expect(kidsPictureFiles().filter((id) => !existsSync(publicFile(`pictures/${id}.svg`)))).toEqual([]);
  });

  it("has a monster that speaks every interface language", () => {
    const locales = new URL("../../../../packages/core/src/modules/i18n/locales", import.meta.url);
    expect([...KIDS_VOICE_LANGS]).toEqual(
      readdirSync(locales)
        .map((file) => file.replace(".json", ""))
        .sort(),
    );
  });
});
