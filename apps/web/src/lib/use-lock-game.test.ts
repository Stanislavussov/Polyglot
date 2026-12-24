/**
 * Spec — one visit to "Crack the code":
 *
 * 1. A game is five locks in the chosen language; "all mixed" takes the studied languages in turn. A language no longer
 *    studied, or one the game cannot speak, gives way to one it can.
 * 2. The right code opens the lock. A wrong one changes nothing but points at a clue it goes against, until a dial turns.
 * 3. Tries are not limited. A lock counts as clean only when opened at once and without a translation.
 * 4. The learner may ask for the code; the lock then does not count as opened.
 * 5. Clues that were translated or gone against come back at the end.
 * 6. A reload brings the same lock back with its dials, its clues and what was opened. A broken memory starts afresh.
 * 7. Only a dealt game counts as started, and only its last lock as finished.
 */
import { ALL_LANGUAGES } from "@polyglot/core/word-snake";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { holds } from "./code-lock/clues";

const steps = vi.hoisted(() => vi.fn());
vi.mock("./practice-log", () => ({ practiceStep: steps }));
vi.mock("./haptics", () => ({ haptic: () => undefined }));

const { LOCKS_PER_GAME, useLockGame } = await import("./use-lock-game");
type Game = ReturnType<typeof useLockGame>;

const visit = (studied: string[] = ["de"]): Game => useLockGame(() => studied);
function started(studied?: string[]): Game {
  const game = visit(studied);
  game.start();
  return game;
}
const dial = (game: Game, code: readonly number[]) => {
  for (const [place, digit] of code.entries()) game.turn(place, digit);
};
function open(game: Game): void {
  dial(game, game.lock.value?.code ?? []);
  game.tryCode();
}
/** One step off in the first place: it cannot be the code. */
function miss(game: Game): void {
  const [first = 0, ...rest] = game.lock.value?.code ?? [];
  dial(game, [(first + 1) % 10, ...rest]);
  game.tryCode();
}

let kept: Map<string, string>;
beforeEach(() => {
  kept = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
  });
  steps.mockReset();
});

describe("useLockGame", () => {
  it("plays five locks in the studied language and ends", () => {
    const game = started();
    for (let i = 0; i < LOCKS_PER_GAME; i++) {
      expect(game.phase.value).toBe("playing");
      expect(game.lock.value?.lang).toBe("de");
      open(game);
      expect(game.lock.value?.outcome).toBe("opened");
      game.next();
    }
    expect(game.phase.value).toBe("done");
    expect(game.clean.value).toBe(LOCKS_PER_GAME);
    expect(game.toRemember.value).toEqual([]);
    expect(steps.mock.calls).toEqual([
      ["lock", "started"],
      ["lock", "finished"],
    ]);
  });

  it("takes the studied languages in turn when all are mixed", () => {
    const game = visit(["de", "cs"]);
    game.playIn(ALL_LANGUAGES);
    expect(game.phase.value).toBe("intro");
    game.start();
    const langs = Array.from({ length: LOCKS_PER_GAME }, () => {
      const lang = game.lock.value?.lang;
      open(game);
      game.next();
      return lang;
    });
    expect(langs.every((lang, i) => i === 0 || lang !== langs[i - 1])).toBe(true);
  });

  it("gives way to a language it can speak", () => {
    const game = visit(["de", "cs"]);
    game.playIn("cs");
    expect(game.language.value).toBe("cs");
    expect(visit(["de"]).language.value).toBe("de");
    expect(visit(["sk", "de"]).language.value).toBe("de");
    expect(visit(["sk"]).language.value).toBe("en");
  });

  it("points at a clue the wrong code goes against, until a dial turns", () => {
    const game = started();
    miss(game);
    const { clues = [], dials = [], outcome } = game.lock.value ?? {};
    expect(outcome).toBeNull();
    const clue = clues[game.against.value ?? -1];
    expect(clue && holds(clue, dials)).toBe(false);
    game.turn(0, 5);
    expect(game.against.value).toBeNull();
    open(game);
    expect(game.lock.value?.outcome).toBe("opened");
  });

  it("goes round from nine to zero and back", () => {
    const game = started();
    game.turn(1, 10);
    expect(game.lock.value?.dials[1]).toBe(0);
    game.turn(1, -1);
    expect(game.lock.value?.dials[1]).toBe(9);
  });

  it("does not count a lock opened with help, a second try or the code shown", () => {
    const game = started();
    miss(game);
    open(game);
    game.next();
    game.translate(1);
    const translated = game.lock.value?.clues[1];
    open(game);
    game.next();
    game.showCode();
    expect(game.lock.value).toMatchObject({ outcome: "shown", dials: game.lock.value?.code });
    game.next();
    open(game);
    expect(game.clean.value).toBe(1);
    expect(game.toRemember.value).toHaveLength(2);
    expect(game.toRemember.value[1]).toEqual({ clue: translated, lang: "de" });
  });

  it("cannot leave a closed lock behind or change an open one", () => {
    const game = started();
    game.next();
    expect(game.index.value).toBe(0);
    open(game);
    game.turn(0, 9);
    game.translate(0);
    game.showCode();
    expect(game.lock.value).toMatchObject({ outcome: "opened", dials: game.lock.value?.code, translated: [] });
  });

  it("comes back to the same lock after a reload, starting nothing anew", () => {
    const game = started();
    open(game);
    game.next();
    game.turn(2, 7);
    game.translate(0);
    const again = visit();
    expect(again.lock.value).toEqual(game.lock.value);
    expect(again.index.value).toBe(1);
    expect(steps).toHaveBeenCalledTimes(1);
  });

  it("starts afresh from a memory it cannot read", () => {
    for (const broken of ["{", "null", '{"level":"x","locks":[{"lang":"xx"}],"index":3}', '{"locks":7}']) {
      kept.set("polyglot.lock", broken);
      const game = visit();
      expect(game.phase.value).toBe("intro");
      expect(game.level.value).toBe("easy");
    }
  });

  it("deals new locks when the language changes mid-game", () => {
    const game = started(["de", "cs"]);
    open(game);
    game.next();
    game.playIn("cs");
    expect(game.index.value).toBe(0);
    expect(game.lock.value?.lang).toBe("cs");
  });
});
