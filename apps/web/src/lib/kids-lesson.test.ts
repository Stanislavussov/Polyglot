/**
 * Spec — what a kids lesson is made of:
 *
 * 1. A new letter, word or colour is shown before it is ever asked for; sentences use only what was taught before.
 * 2. Every question has its right answer among the options once, and only things of the same kind beside it.
 * 3. The same question is never asked twice in a row.
 * 4. Old things come back in every lesson of new ones, what was missed among them, the best known last.
 * 5. In a sentence, the other half of it is never offered as a trap.
 * 6. Every fifth lesson brings nothing new, and after the last lesson only such lessons follow.
 * 7. A missed thing is asked for again in the same lesson, a little later and with one wrong picture only.
 * 8. A lesson stays short enough for a small child.
 * 9. A child who reads gets the same lessons in writing: read a word, find a word, pairs of picture and word, letters
 *    and words to put in order.
 * 10. Everything said or shown has its recording and picture in the build.
 */
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { KIDS_LESSONS, KIDS_SOUNDS, KIDS_STICKERS, kidsClips, kidsItem, kidsPictureFiles } from "./kids-content";
import { type KidsStep, kidsSteps, lessonAt, lessonClips, stickerAt, withRetry } from "./kids-lesson";
import { KIDS_VOICE_LANGS, kidsLineClips } from "./kids-lines";
import type { KidsKnowledge } from "./kids-memory";

const LONGEST_LESSON = 14;
const RANDOMS = [() => 0, () => 0.5, () => 0.999, Math.random];
/** Taught in the lessons before this one. */
const taught = (done: number): string[] =>
  KIDS_LESSONS.slice(0, done).flatMap((lesson) => (lesson.kind === "items" ? lesson.items : []));
const knowledge = (done: number, good = 1): KidsKnowledge =>
  Object.fromEntries(taught(done).map((id, at) => [id, { good, at: Math.min(at, done - 1) }]));
const everyLesson = RANDOMS.flatMap((random) =>
  [...KIDS_LESSONS.keys(), KIDS_LESSONS.length, KIDS_LESSONS.length + 50].map((done) => ({
    done,
    steps: kidsSteps(done, knowledge(done), random),
  })),
);
const asked = (step: KidsStep): [string, string[]][] => {
  if (step.type === "find") return [[step.item, step.options]];
  if (step.type === "build") return step.sentence.slots.map((id, at) => [id, step.options[at] as string[]]);
  return [];
};
const readerLessons = RANDOMS.flatMap((random) =>
  [...KIDS_LESSONS.keys(), KIDS_LESSONS.length].map((done) => ({
    done,
    steps: kidsSteps(done, knowledge(done), random, "reader"),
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

  it("repeats what was missed, more easily, and ends with what the child knows best", () => {
    const now = {
      ...knowledge(6, 2),
      dog: { good: 0, at: 4 },
      cat: { good: 0, at: 4 },
      apple: { good: 5, at: -60 },
    };
    const last = kidsSteps(6, now).slice(-3);
    expect(last.map((step) => step.type === "find" && step.item)).toEqual([
      expect.stringMatching(/dog|cat/),
      expect.stringMatching(/dog|cat/),
      "apple",
    ]);
    expect(last.map((step) => step.type === "find" && step.options.length)).toEqual([2, 2, 3]);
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

  it("brings nothing new in every fifth lesson and after the last one", () => {
    const reviews = KIDS_LESSONS.flatMap(({ kind }, at) => (kind === "review" ? [at + 1] : []));
    expect(reviews).toEqual(reviews.map((_, i) => (i + 1) * 5));
    expect(lessonAt(KIDS_LESSONS.length + 7)).toEqual({ kind: "review" });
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

describe("kidsSteps for a reader", () => {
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
    const recorded = [...kidsClips().map(({ id }) => id), ...KIDS_SOUNDS];
    for (const { steps } of [...everyLesson, ...readerLessons])
      expect(recorded).toEqual(expect.arrayContaining(lessonClips(steps)));
    expect([...recorded, ...kidsLineClips()].filter((id) => !existsSync(publicFile(`audio/${id}.mp3`)))).toEqual([]);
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
