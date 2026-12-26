import { CLUES_PER_STORY, DENIALS, denied, STORIES, STORY_OPTIONS, type Story } from "@polyglot/core/lock-books";
import { type Clue, type ClueKind, CODE_LENGTH, type Code, holds, type Place } from "./clues";
import { LEVEL_STARTS, type StoryClue, storyHolds } from "./stories";

export const LOCK_LEVELS = ["easy", "medium", "hard"] as const;
export type LockLevel = (typeof LOCK_LEVELS)[number];

export type Theme = Story | "numbers";
export const THEMES: readonly Theme[] = [...STORIES, "numbers"];

const STORIES_PER_GAME = 4;
export const LOCKS_PER_GAME = STORIES_PER_GAME + 1;

export type LockClue = Clue | StoryClue;
export const fits = (clue: LockClue, code: Code): boolean =>
  clue.kind === "story" ? storyHolds(clue, code) : holds(clue, code);

export interface Lock {
  theme: Theme;
  /** Digits, or for a story the numbers of the words on its dials. */
  code: Code;
  /** Together they leave exactly one code; without any one of them there would be several. */
  clues: readonly LockClue[];
}

export const MIN_CLUES = 2;
export const MAX_CLUES = 5;

/**
 * `own` is what the level is about and every lock has at least two of; `also` comes from below, to make the code single.
 * Easy: number words and ordinals. Medium: numbers to 99 and comparisons. Hard: either, neither, only, superlatives.
 */
export const LEVEL_KINDS: Record<LockLevel, { own: readonly ClueKind[]; also: readonly ClueKind[] }> = {
  easy: { own: ["has", "hasNot", "sum", "parity"], also: ["is", "compare"] },
  medium: { own: ["pair", "compare", "twice", "more", "same"], also: ["has", "sum", "parity"] },
  hard: {
    own: ["either", "neither", "range", "largest", "onlyParity", "different"],
    also: ["twice", "more", "sum", "compare"],
  },
};

/** Said twice in one lock these only repeat themselves or give the code away. */
const ONCE: ReadonlySet<ClueKind> = new Set([
  "is",
  "pair",
  "twice",
  "more",
  "same",
  "sum",
  "largest",
  "onlyParity",
  "different",
]);
/** One clue must narrow the thousand codes to this many, or there is nowhere to begin but guessing. */
const STRONG = 100;

const LEADING = 3;

const PLACES: readonly Place[] = [0, 1, 2];
const DIGITS = Array.from({ length: 10 }, (_, digit) => digit);
const combinations = (words: number): readonly Code[] =>
  Array.from({ length: words ** CODE_LENGTH }, (_, n) =>
    PLACES.map((place) => Math.floor(n / words ** (CODE_LENGTH - 1 - place)) % words),
  );
const ALL_CODES = combinations(10);
const STORY_CODES = combinations(STORY_OPTIONS);

export const codesFor = (theme: Theme, clues: readonly LockClue[]): readonly Code[] =>
  (theme === "numbers" ? ALL_CODES : STORY_CODES).filter((code) => clues.every((clue) => fits(clue, code)));

/** Takes out what the rest can do without, the last said first, and puts the most telling clue on top. */
function trimmed<T extends LockClue>(theme: Theme, said: readonly T[]): T[] {
  let clues = [...said];
  for (const clue of [...said].reverse()) {
    const without = clues.filter((kept) => kept !== clue);
    if (codesFor(theme, without).length === 1) clues = without;
  }
  const strength = (clue: T): number => codesFor(theme, [clue]).length;
  return clues.sort((a, b) => strength(a) - strength(b));
}

type Random = () => number;

function shuffled<T>(items: readonly T[], random: Random): T[] {
  const mixed = [...items];
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [mixed[i], mixed[j]] = [mixed[j] as T, mixed[i] as T];
  }
  return mixed;
}

/** Every true thing the game can say about this code. */
function truths(code: Code, random: Random): Clue[] {
  const at = (place: Place): number => code[place] ?? 0;
  const pairs = PLACES.flatMap((place) => PLACES.filter((than) => than !== place).map((than) => ({ place, than })));
  const said: Clue[] = [
    { kind: "sum", total: code.reduce((sum, digit) => sum + digit, 0) },
    { kind: "different" },
    { kind: "onlyParity", even: true },
    { kind: "onlyParity", even: false },
    { kind: "pair", end: "first", value: at(0) * 10 + at(1) },
    { kind: "pair", end: "last", value: at(1) * 10 + at(2) },
    ...DIGITS.map((digit): Clue => ({ kind: code.includes(digit) ? "has" : "hasNot", digit })),
    ...pairs.map((pair): Clue => ({ kind: "compare", ...pair, greater: at(pair.place) > at(pair.than) })),
    ...pairs.map((pair): Clue => ({ kind: "twice", ...pair })),
    ...pairs.map((pair): Clue => ({ kind: "more", ...pair, by: at(pair.place) - at(pair.than) })),
    ...pairs.filter(({ place, than }) => place < than).map((pair): Clue => ({ kind: "same", ...pair })),
  ];
  for (const place of PLACES) {
    const digit = at(place);
    const [other = 0, second = 0] = shuffled(
      DIGITS.filter((candidate) => candidate !== digit),
      random,
    );
    said.push(
      { kind: "is", place, digit },
      { kind: "parity", place, even: digit % 2 === 0 },
      { kind: "largest", place },
      { kind: "either", place, digits: digit < other ? [digit, other] : [other, digit] },
      { kind: "neither", place, digits: other < second ? [other, second] : [second, other] },
      {
        kind: "range",
        place,
        above: digit - 1 - Math.floor(random() * 2),
        below: digit + 1 + Math.floor(random() * 2),
      },
    );
  }
  return said.filter((clue) => isFair(clue, code) && holds(clue, code));
}

/** True, but not worth saying: a trap of arithmetic rather than of language. */
function isFair(clue: Clue, code: Code): boolean {
  switch (clue.kind) {
    // Whether zero is even is a question of mathematics.
    case "parity":
      return code[clue.place] !== 0;
    case "onlyParity":
      return !code.includes(0);
    // "Zero is twice zero" and "04 is the number four" are true and misleading.
    case "twice":
      return code[clue.than] !== 0;
    case "pair":
      return clue.value >= 10;
    // "One more" needs another form of the numeral in several languages.
    case "more":
      return clue.by >= 2;
    // A range of one digit is that digit in disguise, and "greater than minus one" says nothing.
    case "range":
      return clue.above >= 1 && clue.below <= 9 && clue.below - clue.above > 2;
    default:
      return true;
  }
}

function numberLock(level: LockLevel, random: Random): Lock | null {
  const code = Array.from({ length: CODE_LENGTH }, () => Math.floor(random() * 10));
  const { own, also } = LEVEL_KINDS[level];
  const said = shuffled(truths(code, random), random);
  // Kind by kind, not clue by clue: there are ten things to say about which digits are there and one about their sum.
  // Only a few of the level's kinds lead each lock: with all of them the strongest ones would make up every lock.
  const mixed = shuffled(own, random);
  const lead = mixed.slice(0, LEADING);
  const kinds = [...lead, ...shuffled([...also, ...lead], random), ...mixed.slice(LEADING), ...shuffled(also, random)];
  const clues: Clue[] = [];
  let left = ALL_CODES;
  for (const kind of kinds) {
    if (left.length === 1) break;
    if (ONCE.has(kind) && clues.some((clue) => clue.kind === kind)) continue;
    const clue = said.find((candidate) => candidate.kind === kind && !clues.includes(candidate));
    if (!clue) continue;
    const narrowed = left.filter((candidate) => holds(clue, candidate));
    if (narrowed.length === left.length) continue;
    clues.push(clue);
    left = narrowed;
  }
  if (left.length !== 1) return null;
  const ordered = trimmed("numbers", clues);
  const good =
    ordered.length >= MIN_CLUES &&
    ordered.length <= MAX_CLUES &&
    ordered.filter((clue) => own.includes(clue.kind)).length >= 2 &&
    ordered[0] !== undefined &&
    codesFor("numbers", ordered.slice(0, 1)).length <= STRONG;
  return good ? { theme: "numbers", code, clues: ordered } : null;
}

const STORY_MIN_CLUES = 3;
/** Sentences that are not among the easiest, in a story above the easy level; one at least is of the level itself. */
const STORY_OWN = 2;
const MAX_DENIALS = 2;

function storyLock(story: Story, level: LockLevel, random: Random): Lock | null {
  const code = PLACES.map(() => Math.floor(random() * STORY_OPTIONS));
  const start = LEVEL_STARTS[level];
  const end = LOCK_LEVELS.map((name) => LEVEL_STARTS[name]).find((next) => next > start) ?? CLUES_PER_STORY;
  const said = Array.from(
    { length: CLUES_PER_STORY + DENIALS },
    (_, id): StoryClue => ({ kind: "story", story, id }),
  ).filter((clue) => (clue.id < end || denied(clue.id)) && fits(clue, code));
  const isOwn = (clue: StoryClue): boolean => clue.id >= start && clue.id < end;
  const own = shuffled(said.filter(isOwn), random);
  const queue = [
    ...own.slice(0, LEADING),
    ...shuffled(
      said.filter((clue) => !own.slice(0, LEADING).includes(clue)),
      random,
    ),
  ];
  const clues: StoryClue[] = [];
  let left = STORY_CODES;
  for (const clue of queue) {
    if (left.length === 1) break;
    const narrowed = left.filter((candidate) => fits(clue, candidate));
    if (narrowed.length < left.length) clues.push(clue);
    left = narrowed;
  }
  if (left.length !== 1) return null;
  const ordered = trimmed(story, clues);
  const good =
    ordered.length >= STORY_MIN_CLUES &&
    ordered.length <= MAX_CLUES &&
    ordered.some(isOwn) &&
    ordered.filter(({ id }) => id >= Math.min(start, LEVEL_STARTS.medium) && id < end).length >= STORY_OWN &&
    ordered.filter(({ id }) => denied(id)).length <= MAX_DENIALS;
  return good ? { theme: story, code, clues: ordered } : null;
}

export function makeLock(theme: Theme, level: LockLevel, random: Random = Math.random): Lock {
  // Most tries fail a rule or two; `puzzle.test.ts` keeps the number of them small.
  for (;;) {
    const lock = theme === "numbers" ? numberLock(level, random) : storyLock(theme, level, random);
    if (lock) return lock;
  }
}

/**
 * Four riddles and a lock with digits, in a new order each time. The riddles are those the learner has not met yet, then those
 * met longest ago. `told`: the latest last.
 */
export function makeGame(level: LockLevel, told: readonly Story[], random: Random = Math.random): Lock[] {
  const fresh = shuffled(
    STORIES.filter((story) => !told.includes(story)),
    random,
  );
  const themes: Theme[] = [...[...fresh, ...told].slice(0, STORIES_PER_GAME), "numbers"];
  return shuffled(themes, random).map((theme) => makeLock(theme, level, random));
}
