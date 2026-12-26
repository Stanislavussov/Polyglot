import { KIDS_LESSONS, KIDS_STICKERS, type KidsLesson, type KidsSentence, kidsItem } from "./kids-content";
import { type KidsKnowledge, toRepeat } from "./kids-memory";
import { KIDS_TUNES, type KidsTune } from "./kids-sounds";

/**
 * `meet`: look and listen. `find`: tap what you hear. `build`: put the pictures of a sentence in, one after another.
 * `pairs`: turn cards over and find two alike; at the places in `words` the word is written instead of drawn.
 * `arrange`: put letters into a word, or words into a sentence.
 * `reshow`: met on an earlier day, so not shown first; a miss says it was forgotten, and then it is shown again.
 * What to `find` is heard; later it may be a written word, or a picture whose word is to be found.
 */
export type KidsStep =
  | { type: "meet"; item: string }
  | { type: "find"; item: string; options: string[]; cue?: "word" | "picture"; reshow?: true }
  | { type: "build"; sentence: KidsSentence; options: [string[], string[]] }
  | { type: "pairs"; cards: string[]; words?: number[] }
  | { type: "arrange"; clip: string; pictures: readonly string[]; pieces: string[]; tiles: string[] };

/** Sounds and pictures, then written words too, then words put together from letters. Everybody begins at the first. */
export const KIDS_LEVELS = ["pictures", "words", "spelling"] as const;
export type KidsLevel = (typeof KIDS_LEVELS)[number];

/** How hard the lessons are, and how far the last ones pull to the next level (up) or to the one before (down). */
export interface KidsGrowth {
  level: KidsLevel;
  pull: number;
}

const PULL_UP = 3;
const PULL_DOWN = -2;
/** So many things missed in one lesson, and it was too hard. */
const TOO_MANY_MISSES = 2;

/**
 * Nobody is asked their age: clean lessons lead to harder ones, and hard ones back to easier. One who cannot read yet
 * soon returns to the pictures, and tries the words again later.
 */
export function grown({ level, pull }: KidsGrowth, misses: number): KidsGrowth {
  const pulled = pull + (misses === 0 ? 1 : misses < TOO_MANY_MISSES ? 0 : -1);
  const step = pulled >= PULL_UP ? 1 : pulled <= PULL_DOWN ? -1 : 0;
  const next = KIDS_LEVELS[KIDS_LEVELS.indexOf(level) + step];
  if (step !== 0 && next) return { level: next, pull: 0 };
  // Past either end there is nowhere to go, and nothing to save up.
  return { level, pull: Math.min(PULL_UP - 1, Math.max(PULL_DOWN + 1, pulled)) };
}

type Random = () => number;

const CHOICES = 3;
/** For something new or missed: one right, one wrong. */
const EASY_CHOICES = 2;
/** Old things in a lesson of new ones: at least three, more when more have waited, as far as the lesson stays short. */
const OLD_ITEMS = 3;
const MOST_OLD_ITEMS = 5;
const LONGEST_LESSON = 14;
/** Of the old things, how many open the lesson. */
const WARM_UP = 2;
const REVIEW_ITEMS = 8;
/** With more than this waiting, something new would only push out what is half learned. */
const BACKLOG = 5;
/** Days without playing after which the first lesson brings nothing new. */
const LONG_AWAY = 10;
const PAIRS = 3;
/** Other questions between a miss and the same thing asked again. */
const RETRY_AFTER = 2;
/** Longer words are read, not put together: too many letters for a phone and for a child. */
const SPELLABLE = /^[a-z]{2,6}$/;
const LESSON_SPELLINGS = 3;
const REVIEW_SPELLINGS = 2;

/** Where a child stands: the next lesson of the course, the last day they played and the lessons finished on it. */
export interface KidsPlace {
  next: number;
  lastDay: number | null;
  today: number;
}

/**
 * The first lesson of a day brings something new, or a child with much to repeat would never move on; the others do
 * only when little is waiting. After the last lesson there is no end: what was learned goes on coming back.
 */
export function lessonOf({ next, lastDay, today }: KidsPlace, knowledge: KidsKnowledge, day: number): KidsLesson {
  const waiting = toRepeat(knowledge, day).length;
  const first = lastDay !== day || today === 0;
  const longAway = lastDay !== null && day - lastDay >= LONG_AWAY && waiting > 0;
  return KIDS_LESSONS[next] && (first ? !longAway : waiting <= BACKLOG) ? KIDS_LESSONS[next] : { kind: "review" };
}
/** The next lesson, the next tune: the same one all evening is what drives a parent mad. */
export const tuneOf = (lesson: number): KidsTune => KIDS_TUNES[lesson % KIDS_TUNES.length] as KidsTune;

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

/** What the lesson repeats: what waits, filled up to `least`. The best known comes last, so a lesson ends in success. */
function repeats(
  knowledge: KidsKnowledge,
  day: number,
  except: readonly string[],
  least: number,
  most: number,
  random: Random,
): string[] {
  const waiting = toRepeat(knowledge, day);
  const rest = Object.keys(knowledge).filter((id) => !waiting.includes(id));
  // Without another of its kind there is nothing to choose from.
  const fits = (id: string, _: number, all: string[]) =>
    all.some((other) => other !== id && kidsItem(other).kind === kidsItem(id).kind);
  const able = [...waiting, ...shuffled(rest, random)].filter((id) => !except.includes(id)).filter(fits);
  const count = Math.min(most, Math.max(least, able.filter((id) => waiting.includes(id)).length));
  return able.slice(0, count).sort((a, b) => (knowledge[a]?.good ?? 0) - (knowledge[b]?.good ?? 0));
}

/** Something familiar first ("I know this one!"), then the new, and the best known at the very end. */
function amongOld(fresh: KidsStep[], old: readonly KidsStep[]): KidsStep[] {
  const last = old.length - 1;
  const warm = Math.max(0, last - WARM_UP);
  return [...old.slice(warm, last), ...fresh, ...old.slice(0, warm), ...old.slice(Math.max(0, last))];
}

const room = (fresh: readonly KidsStep[]): number => Math.min(MOST_OLD_ITEMS, LONGEST_LESSON - fresh.length);

const findOld =
  (knowledge: KidsKnowledge, random: Random) =>
  (item: string): KidsStep => ({
    type: "find",
    item,
    options: choices(item, [Object.keys(knowledge)], knowledge[item]?.good ? CHOICES : EASY_CHOICES, random),
  });

function itemSteps(items: readonly string[], knowledge: KidsKnowledge, day: number, random: Random): KidsStep[] {
  const known = (item: string): boolean => item in knowledge;
  const find = (item: string, pool: readonly string[], count = CHOICES): KidsStep => ({
    type: "find",
    item,
    options: choices(item, [pool], count, random),
    ...(known(item) ? { reshow: true } : {}),
  });
  // A new thing is always shown before it is asked for, and the first questions have fewer pictures. What a lesson left
  // halfway showed on another day is only asked for: a child who sees the same cat every time learns to be bored.
  const meeting = items.flatMap((item, index): KidsStep[] => [
    ...(known(item) ? [] : [{ type: "meet", item } as const]),
    ...(index > 0 ? [find(item, items.slice(0, index), Math.min(index + 1, CHOICES))] : []),
  ]);
  const again = shuffledAgain(items, random).map((id) => find(id, items));
  // Letters look alike face down and up; pictures make a game.
  const play = items.length === PAIRS && kidsItem(items[0] as string).kind === "word" ? [pairs(items, random)] : [];
  const fresh = [...meeting, ...again, ...play];
  const old = repeats(knowledge, day, items, OLD_ITEMS, room(fresh), random);
  return amongOld(fresh, old.map(findOld(knowledge, random)));
}

function readingSteps(
  items: readonly string[],
  knowledge: KidsKnowledge,
  day: number,
  random: Random,
  spells: boolean,
): KidsStep[] {
  const read = shuffled(items, random).map(
    (item): KidsStep => ({
      type: "find",
      item,
      options: choices(item, [items], CHOICES, random),
      cue: "word",
      ...(item in knowledge ? { reshow: true } : {}),
    }),
  );
  const fresh = [
    ...items.filter((item) => !(item in knowledge)).map((item): KidsStep => ({ type: "meet", item })),
    ...read,
    ...(items.length === PAIRS ? [wordPairs(items, random)] : []),
    ...(spells ? spellings(shuffled(items, random), random).slice(0, LESSON_SPELLINGS) : []),
  ];
  const old = repeats(knowledge, day, items, OLD_ITEMS, room(fresh), random);
  return amongOld(fresh, written(old.map(findOld(knowledge, random))));
}

function readingReview(knowledge: KidsKnowledge, day: number, random: Random, spells: boolean): KidsStep[] {
  return reviewSteps(knowledge, day, random).flatMap((step, at, all) => {
    if (step.type !== "pairs") return written(all).slice(at, at + 1);
    const others = Object.keys(knowledge).filter((id) => !step.cards.includes(id));
    const spelled = spells ? spellings(shuffled(others, random), random).slice(0, REVIEW_SPELLINGS) : [];
    return [wordPairs([...new Set(step.cards)], random), ...spelled];
  });
}

function reviewSteps(knowledge: KidsKnowledge, day: number, random: Random): KidsStep[] {
  const asked = repeats(knowledge, day, [], REVIEW_ITEMS, REVIEW_ITEMS, random);
  const words = shuffled(
    Object.keys(knowledge).filter((id) => kidsItem(id).kind === "word"),
    random,
  );
  const game = words.length >= PAIRS ? [pairs(words, random)] : [];
  // The pairs stand in the middle, not first: a lesson opens and ends with something the child can do.
  const finds = amongOld([], asked.map(findOld(knowledge, random)));
  const middle = Math.ceil(finds.length / 2);
  return [...finds.slice(0, middle), ...game, ...finds.slice(middle)];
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

/** The steps of a lesson, dealt anew each time. */
export function kidsSteps(
  lesson: KidsLesson,
  knowledge: KidsKnowledge,
  day: number,
  random: Random = Math.random,
  level: KidsLevel = "pictures",
): KidsStep[] {
  const reads = level !== "pictures";
  const spells = level === "spelling";
  if (lesson.kind === "review")
    return reads ? readingReview(knowledge, day, random, spells) : reviewSteps(knowledge, day, random);
  if (lesson.kind === "items") {
    if (!reads) return itemSteps(lesson.items, knowledge, day, random);
    if (kidsItem(lesson.items[0] as string).kind !== "letter")
      return readingSteps(lesson.items, knowledge, day, random, spells);
    return written(itemSteps(lesson.items, knowledge, day, random));
  }
  const { sentences } = lesson;
  const built = sentenceSteps(sentences, knowledge, random);
  // Seen as pictures first, so the words to put in order already mean something.
  const fresh = spells
    ? [...built.slice(sentences.length), ...sentences.map((sentence) => wordOrder(sentence, random))]
    : built;
  const inside = sentences.flatMap(({ slots }) => slots);
  const old = repeats(knowledge, day, inside, OLD_ITEMS, room(fresh), random).map(findOld(knowledge, random));
  return amongOld(fresh, reads ? written(old) : old);
}

/** A thing just missed is asked for once more a little later, with fewer pictures: the child leaves it having done it. */
export function withRetry(steps: readonly KidsStep[], index: number, random: Random = Math.random): KidsStep[] {
  const now = steps[index];
  if (now?.type !== "find") return [...steps];
  const { reshow, ...question } = now;
  const retry: KidsStep = { ...question, options: choices(now.item, [now.options], EASY_CHOICES, random) };
  const back: KidsStep[] = reshow ? [{ type: "meet", item: now.item }, retry] : [retry];
  const same = (step: KidsStep | undefined) => step?.type === "find" && step.item === now.item;
  let at = index + 1 + RETRY_AFTER;
  while (at < steps.length && (same(steps[at - 1]) || same(steps[at]))) at += 1;
  return [...steps.slice(0, at), ...back, ...steps.slice(at)];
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
