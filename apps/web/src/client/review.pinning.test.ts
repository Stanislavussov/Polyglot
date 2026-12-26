/**
 * Spec — moving the logic out of the component changed nothing. The snapshot beside this file was recorded by playing
 * these scenarios on the component as it was before the move (`ReviewView.vue` at 3684d997), not on the code under test.
 * So a difference is a change of behaviour: never accept it with `-u` unless the change is meant.
 */
import { expect, it } from "vitest";
import { ApiError } from "../lib/api-error";
import type { CardFrontFields, Rating, ReviewCard, ReviewState } from "../lib/types";
import { createReview, type ReviewOptions, reviewScreen } from "./review";

type Answer = ReviewState | Error;

interface World extends ReviewOptions {
  /** What the server answers, in turn; the last one is repeated. */
  next?: Answer[];
  rate?: Answer[];
  card?: Answer[];
  remove?: Error[];
  save?: Error[];
  kept?: { task: string; seen: number[] };
  /** A day's plan is under way. */
  onPlan?: boolean;
}

interface Screen {
  see: () => Record<string, unknown>;
  start: () => unknown;
  reveal: () => unknown;
  rate: (rating: Rating) => unknown;
  tap: (rating: Rating) => unknown;
  remove: () => unknown;
  undo: () => unknown;
  retry: () => unknown;
  again: () => unknown;
  plan: (left: number) => unknown;
  panel: (open: boolean) => unknown;
  field: (field: keyof CardFrontFields, enabled: boolean) => unknown;
}

interface Outside {
  api: Record<string, (...args: never[]) => Promise<unknown>>;
  signal: (text: string) => void;
  now: () => number;
  stored: { value: unknown };
}

const card = (entryId: number, ahead = false): ReviewCard => ({
  entryId,
  ahead,
  front: {
    headword: `word${entryId}`,
    synonyms: [],
    example: null,
    hint: null,
    available: { hint: true, synonyms: true, example: false },
  },
  detail: {
    id: entryId,
    original: `word${entryId}`,
    sourceLang: "de",
    emoji: null,
    createdAt: "2026-12-26T00:00:00Z",
    translations: [],
    inputType: "word",
    nativeMeaning: null,
    difficulty: null,
    sourceUsage: null,
    details: [],
    etymology: null,
    etymologyEligible: false,
  },
  audio: { langs: ["de"], access: "ok" },
});
const deal = (entryId: number, more: Partial<ReviewState> = {}): ReviewState => ({
  card: card(entryId),
  dueCount: 1,
  ...more,
});
const none: ReviewState = { card: null, dueCount: 0 };
const gone = new ApiError(404, { code: "not_found" });
const down = new ApiError(500, {});

function openScreen(world: World, { api, signal, now, stored }: Outside): Screen {
  const review = createReview(
    {
      api: api as never,
      haptics: { play: (event) => signal(`haptic ${event}`) },
      practice: { step: (mode, step) => signal(`${mode} ${step}`) },
      clock: { now },
      today: {
        read: <T>() => stored.value as T | null,
        write: (_, value) => {
          stored.value = value;
        },
      },
    },
    world,
  );
  return {
    see() {
      const { dealt, ...rest } = review.get();
      const shown = dealt?.card ? { id: dealt.card.entryId, ahead: dealt.card.ahead } : null;
      return {
        screen: reviewScreen(review.get(), { task: world.task, onPlan: world.onPlan ?? false, ofDay: false }),
        card: shown,
        ...rest,
      };
    },
    start: review.start,
    reveal: review.reveal,
    rate: review.rate,
    tap: review.rateByTap,
    remove: review.remove,
    undo: review.undo,
    retry: review.retry,
    again: review.anotherRound,
    plan: review.planWants,
    panel: review.setFrontPanel,
    field: review.setFrontField,
  };
}

const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};

type Step =
  | [action: Exclude<keyof Screen, "see">, ...args: unknown[]]
  | ["wait", number]
  | ["two presses", Rating, Rating];

/** Only what changed, a line a state: a snapshot nobody can read is one nobody checks. */
function changes(before: Record<string, unknown>, after: Record<string, unknown>): string {
  const changed = Object.keys(after)
    .sort()
    .filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
  return changed.map((key) => `${key}=${JSON.stringify(after[key])}`).join(" ") || "nothing";
}

/** Plays the steps and writes down what the learner sees right after each press and once it has settled. */
async function play(world: World, steps: Step[]): Promise<unknown> {
  let clock = 1000;
  const asked: string[] = [];
  const signals: string[] = [];
  const stored = { value: (world.kept ?? null) as unknown };
  const server =
    (name: string, answers: readonly unknown[] = [undefined]) =>
    async (...args: unknown[]) => {
      asked.push(`${name} ${JSON.stringify(args)}`);
      const answer = answers[Math.min(asked.filter((line) => line.startsWith(`${name} `)).length, answers.length) - 1];
      if (answer instanceof Error) throw answer;
      return answer;
    };
  const front: CardFrontFields = { hint: false, synonyms: true, example: true };
  const screen = openScreen(world, {
    api: {
      reviewNext: server("next", world.next ?? [deal(1)]),
      reviewCard: server("card", world.card ?? [deal(1)]),
      rate: server("rate", world.rate ?? [deal(2), deal(3), none]),
      removeEntry: server("remove", world.remove),
      restoreEntry: server("restore"),
      cardFront: server("front", [front]),
      setCardFront: server("setFront", world.save),
    },
    signal: (text) => signals.push(text),
    now: () => clock,
    stored,
  });
  const seen: string[] = [];
  let last: Record<string, unknown> = {};
  for (const [action, ...args] of [["start"], ...steps] as Step[]) {
    if (action === "wait") {
      clock += args[0] as number;
      continue;
    }
    if (action === "two presses") for (const rating of args as Rating[]) void screen.rate(rating);
    else (screen[action] as (...given: unknown[]) => unknown)(...args);
    const pressed = screen.see();
    await settle();
    const settled = screen.see();
    seen.push(
      [action, ...args].join(" "),
      `  at once: ${changes(last, pressed)}`,
      `  settled: ${changes(pressed, settled)}`,
    );
    last = settled;
  }
  return { seen, asked, signals, stored: JSON.stringify(stored.value) };
}

const scenarios: [name: string, world: World, steps: Step[]][] = [
  [
    "a round to its end and another",
    {},
    [["reveal"], ["wait", 500], ["tap", "good"], ["rate", "again"], ["rate", "easy"], ["again"]],
  ],
  [
    "a word goes up a stage",
    { rate: [deal(2, { stageUp: "known" }), deal(3)] },
    [
      ["rate", "good"],
      ["rate", "hard"],
    ],
  ],
  ["a double tap", {}, [["reveal"], ["wait", 100], ["tap", "good"], ["wait", 300], ["tap", "good"]]],
  ["no words at all", { next: [none] }, [["rate", "good"], ["reveal"]]],
  ["no words, a plan under way", { next: [none], onPlan: true }, []],
  ["the server is down, then back", { next: [down, deal(1)] }, [["retry"]]],
  ["a grade that is refused", { rate: [down, deal(2)] }, [["rate", "good"], ["retry"], ["rate", "good"]]],
  ["a word deleted elsewhere", { rate: [gone], next: [deal(1), deal(5)] }, [["rate", "good"]]],
  ["removed and brought back", { next: [deal(1), deal(2)] }, [["remove"], ["undo"], ["rate", "good"]]],
  ["removed, then a grade", { next: [deal(1), deal(2)] }, [["remove"], ["rate", "good"], ["undo"]]],
  ["removed, but already gone", { remove: [gone], next: [deal(1), deal(2)] }, [["remove"], ["undo"]]],
  ["not removed", { remove: [down] }, [["remove"], ["retry"]]],
  ["the word asked for", { entry: 9, card: [deal(9)], dictionary: 7 }, [["rate", "good"]]],
  ["the word asked for is gone", { entry: 9, card: [gone] }, [["rate", "good"]]],
  [
    "one dictionary to its end, a plan under way",
    { dictionary: 7, rate: [none], onPlan: true },
    [["rate", "good"], ["again"]],
  ],
  [
    "repeating for the day",
    { task: "review" },
    [
      ["plan", 2],
      ["plan", 9],
      ["rate", "again"],
      ["rate", "good"],
    ],
  ],
  [
    "repeating, the plan known late",
    { task: "review", rate: [deal(2), deal(3), deal(4)] },
    [
      ["rate", "good"],
      ["plan", 2],
      ["rate", "good"],
      ["rate", "good"],
    ],
  ],
  [
    "two presses at once",
    {},
    [
      ["two presses", "good", "again"],
      ["rate", "good"],
    ],
  ],
  [
    "repeating, words run out early",
    { task: "review", rate: [none, deal(2)] },
    [
      ["plan", 5],
      ["rate", "good"],
      ["rate", "good"],
    ],
  ],
  [
    "repeating, nothing is wanted",
    { task: "review", rate: [none] },
    [
      ["plan", 0],
      ["rate", "good"],
    ],
  ],
  ["repeating, nothing to repeat", { task: "review", next: [none] }, [["plan", 3]]],
  [
    "learning for the day",
    { task: "learn" },
    [
      ["plan", 1],
      ["rate", "again"],
      ["rate", "hard"],
    ],
  ],
  ["learning, no new words", { task: "learn", next: [none] }, []],
  ["a stage left and opened again", { task: "review", kept: { task: "review", seen: [4, 5] } }, [["rate", "good"]]],
  ["another stage was left", { task: "learn", kept: { task: "review", seen: [4, 5] } }, [["rate", "good"]]],
  [
    "the front is set up",
    { next: [{ ...deal(1), card: card(1, true) }] },
    [["reveal"], ["panel", true], ["field", "hint", true], ["field", "hint", false], ["panel", false], ["panel", true]],
  ],
  [
    "the front is not saved",
    { save: [down] },
    [
      ["panel", true],
      ["field", "hint", true],
      ["rate", "good"],
    ],
  ],
];

it.each(scenarios)("%s", async (_, world, steps) => {
  expect(await play(world, steps)).toMatchSnapshot();
});
