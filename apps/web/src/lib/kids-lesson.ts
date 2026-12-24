import { KIDS_LESSONS, KIDS_STICKERS, type KidsLesson, type KidsSentence, kidsItem } from "./kids-content";
import { type KidsKnowledge, toRepeat } from "./kids-memory";

/**
 * `meet`: look and listen. `find`: tap what you hear. `build`: put the pictures of a sentence in, one after another.
 * `pairs`: turn cards over and find two alike; at the places in `words` the word is written instead of drawn.
 * `arrange`: put letters into a word, or words into a sentence.
 * What to `find` is heard; for a child who reads it may be a written word, or a picture whose word is to be found.
 */
export type KidsStep =
  | { type: "meet"; item: string }
  | { type: "find"; item: string; options: string[]; cue?: "word" | "picture" }
  | { type: "build"; sentence: KidsSentence; options: [string[], string[]] }
  | { type: "pairs"; cards: string[]; words?: number[] }
  | { type: "arrange"; clip: string; pictures: readonly string[]; pieces: string[]; tiles: string[] };

/** `little` cannot read and plays with sounds and pictures; `reader` gets the same lessons in writing. */
export type KidsLevel = "little" | "reader";

type Random = () => number;

const CHOICES = 3;
/** For something new or missed: one right, one wrong. */
const EASY_CHOICES = 2;
const OLD_ITEMS = 3;
const REVIEW_ITEMS = 6;
const PAIRS = 3;
/** Other questions between a miss and the same thing asked again. */
const RETRY_AFTER = 2;
/** Longer words are read, not put together: too many letters for a phone and for a child. */
const SPELLABLE = /^[a-z]{2,6}$/;
const LESSON_SPELLINGS = 3;
const REVIEW_SPELLINGS = 2;

/** After the last lesson there is no end: what was learned goes on coming back. */
export const lessonAt = (done: number): KidsLesson => KIDS_LESSONS[done] ?? { kind: "review" };
export const stickerAt = (lesson: number): string => KIDS_STICKERS[lesson % KIDS_STICKERS.length] as string;

function shuffled<T>(list: readonly T[], random: Random): T[] {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j] as T, result[i] as T];
  }
  return result;
}

/** A second round never opens with what closed the first: that is the same question twice in a row. */
function shuffledAgain<T>(list: readonly T[], random: Random): T[] {
  const [first, ...rest] = shuffled(list, random);
  return first === undefined ? [] : first === list.at(-1) ? [...rest, first] : [first, ...rest];
}

/** The right answer among others of its own kind: a letter among letters, a colour among colours. */
function choices(answer: string, pools: readonly (readonly string[])[], count: number, random: Random): string[] {
  const { kind } = kidsItem(answer);
  const others = pools.flatMap((pool) => shuffled(pool, random));
  const wrong = [...new Set(others)].filter((id) => id !== answer && kidsItem(id).kind === kind);
  return shuffled([answer, ...wrong.slice(0, count - 1)], random);
}

const pairs = (items: readonly string[], random: Random): KidsStep => {
  const picked = items.slice(0, PAIRS);
  return { type: "pairs", cards: shuffled([...picked, ...picked], random) };
};

/** One card of each pair is the picture, the other its written word. */
const wordPairs = (items: readonly string[], random: Random): KidsStep => {
  const picked = items.slice(0, PAIRS);
  const cards = shuffled([...picked, ...picked], random);
  return { type: "pairs", cards, words: cards.flatMap((id, at) => (cards.indexOf(id) < at ? [at] : [])) };
};

function arrange(clip: string, pictures: readonly string[], pieces: string[], random: Random): KidsStep {
  const tiles = shuffled(pieces, random);
  const solved = tiles.join() === pieces.join();
  return { type: "arrange", clip, pictures, pieces, tiles: solved ? [...tiles.slice(1), tiles[0] as string] : tiles };
}
const spellings = (items: readonly string[], random: Random): KidsStep[] =>
  items
    .filter((id) => kidsItem(id).kind !== "letter" && SPELLABLE.test(kidsItem(id).text))
    .map((id) => arrange(id, [id], [...kidsItem(id).text], random));
const wordOrder = (sentence: KidsSentence, random: Random): KidsStep =>
  arrange(sentence.id, sentence.slots, sentence.text.replace(".", "").split(" "), random);

/** Old things take turns: read the word, then find the word. A letter is still asked for by its sound. */
const written = (steps: readonly KidsStep[]): KidsStep[] =>
  steps.map((step, at) =>
    step.type === "find" && kidsItem(step.item).kind !== "letter"
      ? { ...step, cue: at % 2 === 0 ? "word" : "picture" }
      : step,
  );

/** What the lesson repeats. The best known comes last, so a lesson always ends with something the child can do. */
function repeats(knowledge: KidsKnowledge, done: number, except: readonly string[], count: number): string[] {
  return (
    toRepeat(knowledge, done)
      .filter((id) => !except.includes(id))
      // Without another of its kind there is nothing to choose from.
      .filter((id, _, all) => all.some((other) => other !== id && kidsItem(other).kind === kidsItem(id).kind))
      .slice(0, count)
      .sort((a, b) => (knowledge[a]?.good ?? 0) - (knowledge[b]?.good ?? 0))
  );
}

const findOld =
  (knowledge: KidsKnowledge, random: Random) =>
  (item: string): KidsStep => ({
    type: "find",
    item,
    options: choices(item, [Object.keys(knowledge)], knowledge[item]?.good ? CHOICES : EASY_CHOICES, random),
  });

function itemSteps(items: readonly string[], knowledge: KidsKnowledge, done: number, random: Random): KidsStep[] {
  const find = (item: string, pool: readonly string[], count = CHOICES): KidsStep => ({
    type: "find",
    item,
    options: choices(item, [pool], count, random),
  });
  // A new thing is always shown before it is asked for, and the first questions have fewer pictures.
  const meeting = items.flatMap((item, index): KidsStep[] => [
    { type: "meet", item },
    ...(index > 0 ? [find(item, items.slice(0, index), Math.min(index + 1, CHOICES))] : []),
  ]);
  const again = shuffledAgain(items, random).map((id) => find(id, items));
  // Letters look alike face down and up; pictures make a game.
  const play = items.length === PAIRS && kidsItem(items[0] as string).kind === "word" ? [pairs(items, random)] : [];
  const old = repeats(knowledge, done, items, OLD_ITEMS).map(findOld(knowledge, random));
  return [...meeting, ...again, ...play, ...old];
}

function readingSteps(items: readonly string[], knowledge: KidsKnowledge, done: number, random: Random): KidsStep[] {
  const read = shuffled(items, random).map(
    (item): KidsStep => ({ type: "find", item, options: choices(item, [items], CHOICES, random), cue: "word" }),
  );
  return [
    ...items.map((item): KidsStep => ({ type: "meet", item })),
    ...read,
    ...(items.length === PAIRS ? [wordPairs(items, random)] : []),
    ...spellings(shuffled(items, random), random).slice(0, LESSON_SPELLINGS),
    ...written(repeats(knowledge, done, items, OLD_ITEMS).map(findOld(knowledge, random))),
  ];
}

function readingReview(knowledge: KidsKnowledge, done: number, random: Random): KidsStep[] {
  return reviewSteps(knowledge, done, random).flatMap((step, at, all) => {
    if (step.type !== "pairs") return written(all).slice(at, at + 1);
    const others = Object.keys(knowledge).filter((id) => !step.cards.includes(id));
    const spelled = spellings(shuffled(others, random), random).slice(0, REVIEW_SPELLINGS);
    return [wordPairs([...new Set(step.cards)], random), ...spelled];
  });
}

function reviewSteps(knowledge: KidsKnowledge, done: number, random: Random): KidsStep[] {
  const asked = repeats(knowledge, done, [], REVIEW_ITEMS);
  const words = shuffled(
    Object.keys(knowledge).filter((id) => kidsItem(id).kind === "word"),
    random,
  );
  const finds = asked.map(findOld(knowledge, random));
  const middle = Math.ceil(finds.length / 2);
  return [...finds.slice(0, middle), ...(words.length >= PAIRS ? [pairs(words, random)] : []), ...finds.slice(middle)];
}

function sentenceSteps(sentences: readonly KidsSentence[], knowledge: KidsKnowledge, random: Random): KidsStep[] {
  const near = sentences.flatMap(({ slots }) => slots);
  const far = Object.keys(knowledge);
  const build = (sentence: KidsSentence, count: number): KidsStep => {
    const [first, second] = sentence.slots;
    // The other half of the same sentence is no fair trap: the child has just heard it.
    const pick = (answer: string, other: string) =>
      choices(
        answer,
        [near, far].map((pool) => pool.filter((id) => id !== other)),
        count,
        random,
      );
    return { type: "build", sentence, options: [pick(first, second), pick(second, first)] };
  };
  return [
    ...sentences.map((s) => build(s, EASY_CHOICES)),
    ...shuffledAgain(sentences, random).map((s) => build(s, CHOICES)),
  ];
}

/** The lesson that comes after `done` finished ones. */
export function kidsSteps(
  done: number,
  knowledge: KidsKnowledge,
  random: Random = Math.random,
  level: KidsLevel = "little",
): KidsStep[] {
  const lesson = lessonAt(done);
  if (level === "reader") {
    if (lesson.kind === "review") return readingReview(knowledge, done, random);
    // Seen as pictures first, so the words to put in order already mean something.
    if (lesson.kind === "sentences") {
      const { sentences } = lesson;
      const seen = sentenceSteps(sentences, knowledge, random).slice(sentences.length);
      return [...seen, ...sentences.map((sentence) => wordOrder(sentence, random))];
    }
    if (kidsItem(lesson.items[0] as string).kind !== "letter")
      return readingSteps(lesson.items, knowledge, done, random);
    return written(itemSteps(lesson.items, knowledge, done, random));
  }
  if (lesson.kind === "items") return itemSteps(lesson.items, knowledge, done, random);
  if (lesson.kind === "sentences") return sentenceSteps(lesson.sentences, knowledge, random);
  return reviewSteps(knowledge, done, random);
}

/** A thing just missed is asked for once more a little later, with fewer pictures: the child leaves it having done it. */
export function withRetry(steps: readonly KidsStep[], index: number, random: Random = Math.random): KidsStep[] {
  const now = steps[index];
  if (now?.type !== "find") return [...steps];
  const retry: KidsStep = { ...now, options: choices(now.item, [now.options], EASY_CHOICES, random) };
  const same = (step: KidsStep | undefined) => step?.type === "find" && step.item === now.item;
  let at = index + 1 + RETRY_AFTER;
  while (at < steps.length && (same(steps[at - 1]) || same(steps[at]))) at += 1;
  return [...steps.slice(0, at), retry, ...steps.slice(at)];
}

/** The English of a step, clip by clip. A game of pairs has none: there is only its rule. */
export function stepClips(step: KidsStep): string[] {
  if (step.type === "pairs") return [];
  if (step.type === "build") return [step.sentence.id];
  if (step.type === "arrange") return [step.clip];
  const { example } = kidsItem(step.item);
  return step.type === "meet" && example ? [step.item, example] : [step.item];
}

/** Every clip a lesson may need, a wrong tap included: loaded before it starts, so no word comes late. */
export function lessonClips(steps: readonly KidsStep[]): string[] {
  const tapped = (step: KidsStep): string[] => {
    if (step.type === "find") return step.options;
    if (step.type === "build") return step.options.flat();
    return step.type === "pairs" ? step.cards : [];
  };
  return [...new Set(steps.flatMap((step) => [...stepClips(step), ...tapped(step)]))];
}
