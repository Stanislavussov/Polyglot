/**
 * Spec — what a played word may do to its review schedule (the rest of the rules are named by their tests):
 *
 * 1. A due word is graded however it was played.
 * 2. A word not due yet is graded only when it was built unaided or with a hint the learner asked for. A skip, or a hint
 *    that came by itself, is practice: the answer is kept, the schedule stays.
 * 3. A game kept from before `due` was dealt counts its words as not due: a due one only stays due.
 * 4. One miss may be a stray swipe, so at no level does it bring a hint: the word still counts as built unaided.
 */
import { describe, expect, it } from "vitest";
import { type SnakeToken, snakeTokens } from "./items.js";
import {
  createSnakeSession,
  playSnake,
  type SnakeAction,
  type SnakeEvent,
  type SnakeSession,
  snakeSummary,
} from "./session.js";

const ITEMS = [
  { entryId: 1, answer: "give up", clue: "сдаваться", kind: "phrasal_verb" as const },
  { entryId: 2, answer: "weather", clue: "погода", kind: "word" as const },
  { entryId: 3, answer: "break the ice", clue: "растопить лёд", kind: "expression" as const },
];

function newGame(level = "B1", seed = "user-1:2026-12-21"): SnakeSession {
  return createSnakeSession({ items: ITEMS, seed, languageCode: "en", level });
}

function run(session: SnakeSession, actions: SnakeAction[]): { session: SnakeSession; events: SnakeEvent[] } {
  const events: SnakeEvent[] = [];
  let current = session;
  for (const action of actions) {
    const step = playSnake(current, action);
    current = step.session;
    events.push(...step.events);
  }
  return { session: current, events };
}

const board = (s: SnakeSession) => {
  if (!s.board) throw new Error("game is over");
  return s.board;
};

/** Drags the finger along the hidden route and lets go. */
const drag = (s: SnakeSession): SnakeAction[] => {
  const [first, ...rest] = board(s).path;
  return [
    { type: "start", cell: first as number },
    ...rest.map((cell) => ({ type: "enter" as const, cell })),
    { type: "release" },
  ];
};

/** A finished drag that spells the answer except for its last token. */
function wrongEnding(s: SnakeSession): SnakeAction[] {
  const b = board(s);
  const path = b.path.slice(0, -1);
  const last = b.path[b.path.length - 1] as number;
  const want = b.cells[last] as SnakeToken;
  const head = path[path.length - 1] as number;
  const wrong = b.cells.findIndex(
    (t, c) =>
      c !== last &&
      !path.includes(c) &&
      (t.type !== want.type || t.value !== want.value) &&
      Math.abs(Math.floor(c / b.size) - Math.floor(head / b.size)) <= 1 &&
      Math.abs((c % b.size) - (head % b.size)) <= 1,
  );
  return [
    { type: "start", cell: path[0] as number },
    ...path.slice(1).map((cell) => ({ type: "enter" as const, cell })),
    { type: "enter", cell: wrong },
    { type: "release" },
  ];
}

const solveAll = (s: SnakeSession) => {
  let current = s;
  while (current.board) current = run(current, drag(current)).session;
  return current;
};

describe("a game of Snake", () => {
  it("solves an item by dragging through its letters and moves on to the next", () => {
    const game = newGame();
    const { session, events } = run(game, drag(game));
    expect(events[0]).toMatchObject({ type: "solved", result: "solved", points: 10 });
    expect(session.index).toBe(1);
    expect(session.chain).toEqual([]);
  });

  it("lets the learner feel the game first: three boards with no diagonals and no wrong tiles, then real ones", () => {
    const items = [1, 2, 3, 4].map((entryId) => ({ ...ITEMS[0], entryId }) as (typeof ITEMS)[number]);
    let game = createSnakeSession({ items, seed: "warm-up", languageCode: "en", level: "B1" });
    const tileCounts: number[] = [];
    while (game.board) {
      const { cells, path, size } = game.board;
      tileCounts.push(cells.filter((t) => t.type === "tile").length);
      const straight = path.slice(1).every((cell, i) => [1, size].includes(Math.abs(cell - (path[i] as number))));
      if (tileCounts.length <= 3) expect(straight).toBe(true);
      game = run(game, drag(game)).session;
    }
    expect(tileCounts).toEqual([1, 1, 1, 3]);
  });

  it("solves an item tapped cell by cell, without dragging", () => {
    const game = newGame();
    const taps = board(game).path.map((cell) => ({ type: "tap" as const, cell }));
    const { events } = run(game, taps);
    expect(events).toEqual([expect.objectContaining({ type: "solved" })]);
  });

  it("assembles a phrasal verb only with its own particle", () => {
    const game = newGame();
    const { session, events } = run(game, wrongEnding(game));
    expect(events).toEqual([{ type: "missed", autoHint: false }]);
    expect(session.index).toBe(0);
    expect(session.chain).toEqual([]);
  });

  it("assembles an idiom from its first word's letters and its later words' tiles", () => {
    let game = newGame();
    game = run(game, drag(game)).session;
    game = run(game, drag(game)).session;
    const spelled = board(game).path.map((c) => board(game).cells[c]);
    expect(spelled).toEqual(snakeTokens({ answer: "break the ice", kind: "expression" }));
    expect(run(game, drag(game)).events[0]).toMatchObject({ type: "solved" });
  });

  it("pays more for every item in a row solved with no miss and no hint", () => {
    const end = solveAll(newGame());
    expect(end.score).toBe(10 + 20 + 30);
    expect(end.streak).toBe(3);
  });

  it("breaks the streak on a miss but still counts the item as solved alone", () => {
    let game = newGame();
    game = run(game, drag(game)).session;
    game = run(game, wrongEnding(game)).session;
    const { session, events } = run(game, drag(game));
    expect(events[0]).toMatchObject({ type: "solved", result: "solved", points: 10 });
    expect(session.streak).toBe(0);
  });

  it("marks an item solved with a hint as helped and pays the base points", () => {
    const game = newGame();
    const hinted = run(game, [{ type: "hint" }]).session;
    expect(hinted.hint).toBe(board(game).path[0]);
    const { events } = run(hinted, drag(hinted));
    expect(events[0]).toMatchObject({ type: "solved", result: "helped", points: 10 });
  });

  it("puts the shown tile in place when asked again, up to the whole word", () => {
    const start = newGame();
    const { path } = board(start);
    const twice = run(start, [{ type: "hint" }, { type: "hint" }]).session;
    expect(twice.chain).toEqual([path[0]]);
    expect(twice.hint).toBe(path[1]);
    const all = run(
      start,
      Array.from({ length: path.length + 1 }, () => ({ type: "hint" as const })),
    );
    expect(all.events).toEqual([expect.objectContaining({ type: "solved", result: "helped", path })]);
    expect(all.session.index).toBe(1);
  });

  it("takes the hint away together with the cleared letters", () => {
    const game = run(newGame(), [{ type: "hint" }, { type: "hint" }, { type: "clear" }]).session;
    expect(game.chain).toEqual([]);
    expect(game.hint).toBeNull();
  });

  it("keeps the right letters when a miss brings the hint by itself", () => {
    const game = newGame("A2");
    const { path } = board(game);
    const once = run(game, wrongEnding(game)).session;
    const { session } = run(once, wrongEnding(once));
    expect(session.chain).toEqual(path.slice(0, -1));
    expect(session.hint).toBe(path[path.length - 1]);
  });

  it("hides the hint once the learner moves", () => {
    const game = run(newGame(), [{ type: "hint" }]).session;
    const moved = run(game, [{ type: "start", cell: board(game).path[0] as number }]).session;
    expect(moved.hint).toBeNull();
  });

  it("shows a hint by itself sooner for a beginner than for an advanced learner", () => {
    const missTwice = (level: string) => {
      const once = run(newGame(level), wrongEnding(newGame(level))).session;
      return run(once, wrongEnding(once));
    };
    expect(missTwice("A2").events).toEqual([{ type: "missed", autoHint: true }]);
    expect(missTwice("A2").session.hint).not.toBeNull();
    expect(missTwice("C1").events).toEqual([{ type: "missed", autoHint: false }]);

    let advanced = newGame("C1");
    for (let i = 0; i < 3; i++) advanced = run(advanced, wrongEnding(advanced)).session;
    expect(advanced.hint).not.toBeNull();
    expect(advanced.hinted).toBe(true);
  });

  it("reveals the answer on skip, records it as skipped and breaks the streak", () => {
    let game = newGame();
    game = run(game, drag(game)).session;
    const path = board(game).path;
    const { session, events } = run(game, [{ type: "skip" }]);
    expect(events).toEqual([{ type: "skipped", item: ITEMS[1], practice: true, path }]);
    expect(session.results).toEqual(["solved", "skipped"]);
    expect(session.streak).toBe(0);
  });

  it.each(["A1", "B1", "C1"])("takes one stray swipe at %s for no evidence at all", (level) => {
    const game = newGame(level);
    const { session, events } = run(game, wrongEnding(game));
    expect(events).toEqual([{ type: "missed", autoHint: false }]);
    expect(run(session, drag(session)).events[0]).toMatchObject({ type: "solved", result: "solved" });
  });

  describe("and the review schedule", () => {
    const dealt = (due: boolean | undefined): SnakeSession => {
      const game = newGame("A2");
      return { ...game, items: game.items.map((item) => ({ ...item, due })) };
    };
    const outcome = (s: SnakeSession, actions: (s: SnakeSession) => SnakeAction[]) => run(s, actions(s)).events[0];
    const autoHinted = (s: SnakeSession) => {
      const once = run(s, wrongEnding(s)).session;
      return run(once, wrongEnding(once)).session;
    };
    const askedFor = (s: SnakeSession) => run(s, [{ type: "hint" }]).session;
    const skip = (): SnakeAction[] => [{ type: "skip" }];

    it.each([
      { due: true, unaided: false, asked: false, auto: false, skipped: false },
      { due: false, unaided: false, asked: false, auto: true, skipped: true },
      { due: undefined, unaided: false, asked: false, auto: true, skipped: true },
    ])("says what is only practice for a word with due = $due", ({ due, unaided, asked, auto, skipped }) => {
      const game = dealt(due);
      expect(outcome(game, drag)).toMatchObject({ result: "solved", practice: unaided });
      expect(outcome(askedFor(game), drag)).toMatchObject({ result: "helped", practice: asked });
      expect(outcome(autoHinted(game), drag)).toMatchObject({ result: "helped", practice: auto });
      expect(outcome(game, skip)).toMatchObject({ type: "skipped", practice: skipped });
    });

    it("counts a press of the button after a hint that came by itself, even one that ends the word", () => {
      const shown = autoHinted(dealt(false));
      expect(shown.chain).toHaveLength(board(shown).path.length - 1);
      expect(outcome(shown, () => [{ type: "hint" }])).toMatchObject({ result: "helped", practice: false });
    });

    it("forgets the hint asked for with the word it was asked for", () => {
      const first = askedFor(dealt(false));
      const next = run(first, drag(first)).session;
      expect(outcome(autoHinted(next), drag)).toMatchObject({ result: "helped", practice: true });
    });
  });

  it("ends after the last item, sums up, and ignores any further move", () => {
    let game = newGame();
    game = run(game, drag(game)).session;
    game = run(game, [{ type: "hint" }]).session;
    game = run(game, drag(game)).session;
    const last = run(game, [{ type: "skip" }]);
    expect(last.events).toEqual([expect.objectContaining({ type: "skipped" }), { type: "finished" }]);
    expect(last.session.board).toBeNull();
    expect(snakeSummary(last.session)).toEqual({ total: 3, solved: 1, helped: 1, skipped: 1, score: 20 });
    expect(run(last.session, [{ type: "tap", cell: 0 }, { type: "skip" }]).session).toEqual(last.session);
  });

  it("deals the same boards for the same day and other boards for another day", () => {
    expect(newGame("B1", "user-1:2026-12-21")).toEqual(newGame("B1", "user-1:2026-12-21"));
    expect(newGame("B1", "user-1:2026-12-21").board).not.toEqual(newGame("B1", "user-1:2026-12-22").board);
  });

  it("resumes from a stored copy exactly where it stopped", () => {
    let game = newGame();
    game = run(game, drag(game)).session;
    const stored = JSON.parse(JSON.stringify(game)) as SnakeSession;
    expect(run(stored, drag(stored))).toEqual(run(game, drag(game)));
  });

  it("starts already finished when there is nothing to play", () => {
    const empty = createSnakeSession({ items: [], seed: "s", languageCode: "en", level: "B1" });
    expect(empty.board).toBeNull();
    expect(snakeSummary(empty).total).toBe(0);
  });
});
