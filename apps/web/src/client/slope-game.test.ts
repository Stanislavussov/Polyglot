/**
 * Spec — around "Word slope" (what the screen shows is pinned in `test/screens/slope.test.ts`):
 *
 * 1. The sound is opened inside the tap; the pairs are those of the chosen kind and level.
 * 2. A ride left while it loads is ended, not begun behind the page.
 * 3. What was ridden with is kept for the next ride, and told as right or missed.
 * 4. It stands still when nobody watches.
 */
import type { WordPair } from "@polyglot/core/slope-pairs";
import pairs from "@polyglot/core/slope-pairs.json";
import { describe, expect, it, vi } from "vitest";
import { clientOf, keptIn } from "../../test/client-of";
import type { SlopeOptions } from "./game-ports";
import { createSlopeGame } from "./slope-game";
import { loadSlope } from "./slope-store";

const PAIRS = pairs as unknown as readonly WordPair[];

function visit(stage: () => Promise<void> = async () => undefined) {
  const storage = keptIn(new Map());
  const drawn = { pause: vi.fn(() => true), resume: vi.fn(), dispose: vi.fn(), jump: vi.fn(), makeRoom: vi.fn() };
  const open = vi.fn(() => ({ turn: vi.fn(), hush: vi.fn(), sayNow: vi.fn(), close: vi.fn() }));
  let options: SlopeOptions | undefined;
  let show: (here: boolean) => void = () => undefined;
  const client = clientOf({
    storage,
    look: { deviceIsCalm: () => true },
    presence: {
      here: () => true,
      follow: (listener: typeof show) => {
        show = listener;
        return () => undefined;
      },
      onReturn: () => () => undefined,
    },
    requests: { send: async () => null },
    gameSounds: { open },
    gameBooks: { pairs: async () => PAIRS },
    gameStages: {
      slope: async (_surface: object, given: SlopeOptions) => {
        await stage();
        options = given;
        return drawn;
      },
    },
  });
  const game = client.open(createSlopeGame);
  game.pickKind("collocation");
  game.pickLevel("A1");
  return { game, storage, drawn, open, stage: () => options as SlopeOptions, show: (here: boolean) => show(here) };
}

describe("around a ride", () => {
  it("opens the sound inside the tap and brings the chosen pairs", async () => {
    const { game, open, stage } = visit();
    const begun = game.begin();
    expect(open).toHaveBeenCalledWith("slope", { speaks: true, on: true });
    await begun;
    await game.draw({});
    const ridden = stage().families.flatMap(({ partners }) => partners);
    expect(ridden.length).toBeGreaterThan(0);
    expect(ridden.every(({ kind, level }) => kind === "collocation" && level === "A1")).toBe(true);
    expect(stage()).toMatchObject({ calm: true, still: true });
  });

  it("ends a ride that was left while it was loading", async () => {
    let ready = (): void => undefined;
    const { game, drawn } = visit(
      () =>
        new Promise((resolve) => {
          ready = resolve;
        }),
    );
    await game.begin();
    const drawing = game.draw({});
    game.leave();
    game.putAway();
    ready();
    await drawing;
    expect(drawn.dispose).toHaveBeenCalledOnce();
    expect(game.get().phase).toBe("intro");
  });

  it("keeps what was ridden with, and tells the right from the missed", async () => {
    const { game, storage, stage } = visit();
    await game.begin();
    await game.draw({});
    const [first, second] = stage().families.flatMap(({ partners }) => partners) as [WordPair, WordPair];
    stage().onEnd({
      pairs: 2,
      right: 1,
      streak: 1,
      missed: [second],
      played: new Map([
        [first.id, true],
        [second.id, false],
      ]),
    });
    expect(game.get().phase).toBe("done");
    expect(Object.keys(loadSlope(storage).known).sort()).toEqual([first.id, second.id].sort());
    expect(game.right().map(({ id }) => id)).toEqual([first.id]);
    expect(game.missed().map(({ id }) => id)).toEqual([second.id]);
  });

  it("stands still when nobody watches", async () => {
    const { game, drawn, show } = visit();
    await game.begin();
    show(false);
    expect(game.get().paused).toBe(false);
    await game.draw({});
    show(false);
    expect(game.get().paused).toBe(true);
    game.resume();
    expect(drawn.resume).toHaveBeenCalled();
    expect(game.get().paused).toBe(false);
  });
});
