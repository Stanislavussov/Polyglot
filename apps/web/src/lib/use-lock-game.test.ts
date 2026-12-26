/**
 * Spec — one visit to "Crack the code":
 *
 * 1. A game is four riddles and a lock with digits in the chosen language; "all mixed" takes the studied languages in turn. A language no
 *    longer studied, or one the game cannot speak, gives way to one it can.
 * 2. The right code opens the lock. A wrong one changes nothing but points at a clue it goes against, until a dial turns.
 * 3. Tries are not limited. A lock counts as clean only when opened at once and without a translation.
 * 4. The learner may ask for the code; the lock then does not count as opened.
 * 5. Clues that were translated or gone against come back at the end.
 * 6. A reload brings the same lock back with its dials, its clues and what was opened. A broken memory starts afresh.
 * 7. Only a dealt game counts as started, and only its last lock as finished.
 * 8. A game waits for its stories; when they do not come it says so, and trying again brings the same game back.
 * 9. A lock with words cannot be tried before a word is chosen on every dial. Asking for its words is help too.
 * 10. After the game the words of every story are offered once, those of the locks that needed help first. Digits have no words.
 * 11. The device remembers which riddles the learner reached, in any language: none of them comes again while others are left, then those
 *     told longest ago do. A riddle of a game left before it is still new.
 * 12. Opened from the plan it is in the language of the plan, until the learner picks another; a game kept in another one gives way,
 *     and their own choice stays as it was. A language it cannot speak changes nothing.
 */
import { STORIES } from "@polyglot/core/lock-books";
import { ALL_LANGUAGES } from "@polyglot/core/word-snake";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fits, LOCKS_PER_GAME } from "./code-lock/puzzle";

const steps = vi.hoisted(() => vi.fn());
vi.mock("./practice-log", () => ({ practiceStep: steps }));
const loadBooks = vi.hoisted(() => vi.fn());
vi.mock("./code-lock/books", () => ({ loadBooks }));
vi.mock("./haptics", () => ({ haptic: () => undefined }));

const { useLockGame, WORDS } = await import("./use-lock-game");
type Game = ReturnType<typeof useLockGame>;

const visit = (studied: string[] = ["de"], planLang?: string): Game =>
  useLockGame(
    () => studied,
    () => "ru",
    planLang,
  );
async function started(studied?: string[]): Promise<Game> {
  const game = visit(studied);
  await game.start();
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
  dial(game, [(first + 1) % (game.lock.value?.theme === "numbers" ? 10 : 4), ...rest]);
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
  loadBooks.mockReset();
});

describe("useLockGame", () => {
  it("plays five locks in the studied language and ends", async () => {
    const game = await started();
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

  it("takes the studied languages in turn when all are mixed", async () => {
    const game = visit(["de", "cs"]);
    await game.playIn(ALL_LANGUAGES);
    expect(game.phase.value).toBe("intro");
    await game.start();
    const langs = Array.from({ length: LOCKS_PER_GAME }, () => {
      const lang = game.lock.value?.lang;
      open(game);
      game.next();
      return lang;
    });
    expect(langs.every((lang, i) => i === 0 || lang !== langs[i - 1])).toBe(true);
  });

  it("gives way to a language it can speak", async () => {
    const game = visit(["de", "cs"]);
    await game.playIn("cs");
    expect(game.language.value).toBe("cs");
    expect(visit(["de"]).language.value).toBe("de");
    expect(visit(["sk", "de"]).language.value).toBe("de");
    expect(visit(["sk"]).language.value).toBe("en");
  });

  it("is in the language of the plan it was opened from, and keeps the learner's own choice", async () => {
    const both = ["de", "cs"];
    const own = await started(both);
    expect(own.lock.value?.lang).toBe("de");
    const planned = visit(both, "cs");
    await planned.resume();
    expect([planned.phase.value, planned.language.value]).toEqual(["intro", "cs"]);
    await planned.start();
    expect(planned.lock.value?.lang).toBe("cs");
    const code = planned.lock.value?.code;

    const again = visit(both, "cs");
    await again.resume();
    expect([again.phase.value, again.lock.value?.code]).toEqual(["playing", code]);
    expect(visit(both).language.value).toBe("de");
    expect(visit(both, "sk").language.value).toBe("de");
    await again.playIn("de");
    expect(again.lock.value?.lang).toBe("de");
  });

  it("points at a clue the wrong code goes against, until a dial turns", async () => {
    const game = await started();
    miss(game);
    const { clues = [], dials = [], outcome } = game.lock.value ?? {};
    expect(outcome).toBeNull();
    const clue = clues[game.against.value ?? -1];
    expect(clue && fits(clue, dials)).toBe(false);
    game.turn(0, 1);
    expect(game.against.value).toBeNull();
    open(game);
    expect(game.lock.value?.outcome).toBe("opened");
  });

  it("goes round from nine to zero and back", async () => {
    const game = await started();
    while (game.lock.value?.theme !== "numbers") {
      open(game);
      game.next();
    }
    game.turn(1, 10);
    expect(game.lock.value?.dials[1]).toBe(0);
    game.turn(1, -1);
    expect(game.lock.value?.dials[1]).toBe(9);
  });

  it("does not count a lock opened with help, a second try or the code shown", async () => {
    const game = await started();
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

  it("offers the words of every story after the game, those that needed help apart", async () => {
    const game = await started();
    const helped: string[] = [];
    for (let i = 0; i < LOCKS_PER_GAME; i++) {
      const { theme } = game.lock.value ?? {};
      const helps = [() => game.translate(WORDS), () => miss(game), () => game.showCode()];
      if (theme !== "numbers" && theme && helped.length < helps.length) {
        helps[helped.length]?.();
        helped.push(theme);
      }
      open(game);
      game.next();
    }
    const { stories } = game;
    expect(stories.value.helped).toEqual(helped.map((story) => ({ story, lang: "de" })));
    expect(stories.value.clean).toHaveLength(1);
    expect(new Set([...helped, stories.value.clean[0]?.story]).size).toBe(4);
  });

  it("cannot leave a closed lock behind or change an open one", async () => {
    const game = await started();
    game.next();
    expect(game.index.value).toBe(0);
    open(game);
    game.turn(0, 1);
    game.translate(0);
    game.showCode();
    expect(game.lock.value).toMatchObject({ outcome: "opened", dials: game.lock.value?.code, translated: [] });
  });

  it("comes back to the same lock after a reload, starting nothing anew", async () => {
    const game = await started();
    open(game);
    game.next();
    game.turn(2, 3);
    game.translate(0);
    const again = visit();
    expect(again.phase.value).toBe("loading");
    await again.resume();
    expect(again.phase.value).toBe("playing");
    expect(again.lock.value).toEqual(game.lock.value);
    expect(again.index.value).toBe(1);
    expect(steps).toHaveBeenCalledTimes(1);
  });

  it("starts afresh from a memory it cannot read", async () => {
    for (const broken of [
      "{",
      "null",
      '{"level":"x","locks":[{"lang":"xx"}],"index":3}',
      '{"locks":7}',
      '{"locks":[{"lang":"de","theme":"x"}]}',
      '{"told":7}',
      '{"told":["x",null]}',
    ]) {
      kept.set("polyglot.lock", broken);
      const game = visit();
      expect(game.phase.value).toBe("intro");
      expect(game.level.value).toBe("easy");
      await game.start();
      expect(game.phase.value).toBe("playing");
    }
  });

  /** Plays on to the last lock, or to the given number of locks, and names the riddles met. */
  function riddles(game: Game, locks = LOCKS_PER_GAME): string[] {
    return Array.from({ length: locks }, (_, i) => {
      if (i > 0) {
        open(game);
        game.next();
      }
      return game.lock.value?.theme ?? "";
    }).filter((theme) => theme !== "numbers");
  }

  it("tells every riddle before one comes again, then those told longest ago, after a reload too", async () => {
    const first = riddles(await started());
    const second = riddles(await started(["cs"]));
    const third = riddles(await started());
    expect(new Set([...first, ...second, ...third])).toEqual(new Set(STORIES));
    expect(riddles(await started()).sort()).toEqual(first.sort());
  });

  it("keeps a riddle new when the game was left before it", async () => {
    const met = riddles(await started(), 2);
    const rest = [...riddles(await started()), ...riddles(await started())];
    expect(rest.filter((story) => met.includes(story))).toEqual([]);
  });

  it("deals new locks when the language changes mid-game", async () => {
    const game = await started(["de", "cs"]);
    open(game);
    game.next();
    await game.playIn("cs");
    expect(game.index.value).toBe(0);
    expect(game.lock.value?.lang).toBe("cs");
  });

  it("waits for the stories and tries again when they did not come", async () => {
    loadBooks.mockRejectedValueOnce(new Error("offline"));
    const game = await started();
    expect(game.phase.value).toBe("failed");
    expect(steps).not.toHaveBeenCalled();
    await game.retry();
    expect(game.phase.value).toBe("playing");
    expect(loadBooks).toHaveBeenLastCalledWith(["de", "ru"]);

    loadBooks.mockRejectedValueOnce(new Error("offline"));
    const again = visit();
    await again.resume();
    expect(again.phase.value).toBe("failed");
    await again.retry();
    expect(again.lock.value).toEqual(game.lock.value);
  });

  it("needs a word on every dial, and counts a look at their translation as help", async () => {
    const game = await started();
    if (game.lock.value?.theme === "numbers") {
      open(game);
      game.next();
    }
    game.turn(0, 1);
    game.tryCode();
    expect(game.isSet.value).toBe(false);
    expect(game.lock.value).toMatchObject({ misses: 0, outcome: null });
    game.translate(WORDS);
    const before = game.clean.value;
    open(game);
    expect(game.lock.value?.outcome).toBe("opened");
    expect(game.clean.value).toBe(before);
    expect(game.toRemember.value).toEqual([]);
  });
});
