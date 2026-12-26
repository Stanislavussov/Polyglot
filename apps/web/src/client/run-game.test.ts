/**
 * Spec — around "Run by the phrase" (what the screen shows is pinned in `test/screens/run.test.ts`):
 *
 * 1. The sound is opened inside the tap, before anything is waited for.
 * 2. A run counts, and uses up the lessons of the first one, only once it is really drawn.
 * 3. A run left while it loads is ended, not begun behind the page; a part that did not come is told once.
 * 4. What is met, earned and spent is kept at once: a run left halfway counts too.
 * 5. A tip is used up when it is said, not at every change of the picture while it stands there.
 * 6. The second pointing at the same word dashes to it.
 * 7. It stands still when nobody watches, also when the page was put away before it began.
 */
import { RUN_TOPICS, type RunPhrase } from "@polyglot/core/run-phrases";
import phrases from "@polyglot/core/run-phrases.json";
import { describe, expect, it, vi } from "vitest";
import { clientOf, keptIn } from "../../test/client-of";
import type { RunHud, RunResult } from "../lib/phrase-run/hud";
import type { RunOptions } from "./game-ports";
import { createRunGame } from "./run-game";
import { loadRun } from "./run-store";

const PHRASES = phrases as unknown as readonly RunPhrase[];
const hud = (over: Partial<RunHud> = {}): RunHud => ({
  lives: null,
  coins: 0,
  done: 0,
  total: 2,
  phrase: PHRASES[0] as RunPhrase,
  filled: 0,
  missedPart: null,
  words: null,
  lane: 1,
  worth: 1,
  spare: false,
  shield: false,
  magnet: false,
  hinted: false,
  hunt: null,
  note: null,
  ...over,
});

function visit(over: { here?: boolean; stage?: () => Promise<void> } = {}) {
  const storage = keptIn(new Map());
  const order: string[] = [];
  const sound = { turn: vi.fn(), hush: vi.fn(), sayNow: vi.fn(), close: vi.fn() };
  const drawn = {
    pause: vi.fn(() => true),
    resume: vi.fn(),
    dispose: vi.fn(),
    move: vi.fn(),
    steer: vi.fn(),
    hint: vi.fn(),
  };
  let options: RunOptions | undefined;
  let show: (here: boolean) => void = () => undefined;
  const client = clientOf({
    storage,
    look: { deviceIsCalm: () => false },
    presence: {
      here: () => over.here ?? true,
      follow: (listener: typeof show) => {
        show = listener;
        return () => undefined;
      },
      onReturn: () => () => undefined,
    },
    requests: { send: async () => null },
    gameSounds: {
      open: () => {
        order.push("sound");
        return sound;
      },
    },
    gameBooks: {
      phrases: async () => {
        order.push("phrases");
        return PHRASES;
      },
    },
    gameStages: {
      run: async (_surface: object, given: RunOptions) => {
        await over.stage?.();
        options = given;
        return drawn;
      },
    },
  });
  const game = client.open(createRunGame);
  return {
    game,
    storage,
    order,
    sound,
    drawn,
    stage: () => options as RunOptions,
    show: (here: boolean) => show(here),
  };
}

describe("around a run", () => {
  it("opens the sound inside the tap, and counts the run once it is drawn", async () => {
    const { game, order, storage, stage } = visit();
    const begun = game.begin();
    expect(order).toEqual(["sound", "phrases"]);
    await begun;
    expect(game.get().phase).toBe("running");
    expect(loadRun(storage)).toMatchObject({ runs: 0, taught: false });
    await game.draw({});
    expect(stage()).toMatchObject({ teach: true, start: 0, phrases: game.get().phrases });
    expect(loadRun(storage)).toMatchObject({ runs: 1, taught: true });
  });

  it("ends a run that was left while it was loading", async () => {
    let ready = (): void => undefined;
    const { game, drawn, storage } = visit({
      stage: () =>
        new Promise((resolve) => {
          ready = resolve;
        }),
    });
    await game.begin();
    const drawing = game.draw({});
    game.leave();
    game.putAway();
    ready();
    await drawing;
    expect(drawn.dispose).toHaveBeenCalledOnce();
    expect(loadRun(storage).runs).toBe(0);
    expect(game.get().phase).toBe("intro");
  });

  it("says that it could not open, and uses nothing up", async () => {
    const { game, sound, storage } = visit({ stage: () => Promise.reject(new Error("offline")) });
    await game.begin();
    await game.draw({});
    expect(game.get().phase).toBe("failed");
    expect(sound.hush).toHaveBeenCalled();
    expect(loadRun(storage)).toMatchObject({ runs: 0, taught: false });
  });

  it("keeps at once what a run left halfway brought", async () => {
    const { game, storage, stage } = visit();
    await game.begin();
    await game.draw({});
    stage().onCoins(5);
    stage().onSpend("life");
    stage().onMet("one", false);
    game.leave();
    expect(loadRun(storage)).toMatchObject({ coins: 5, bag: { life: 0 }, met: ["one"], missed: ["one"] });
  });

  it("uses a tip up once while it is being said", async () => {
    const { game, stage } = visit();
    await game.begin();
    await game.draw({});
    const { stackTips } = game.get().saved;
    stage().onHud(hud({ note: "stackAgain" }));
    stage().onHud(hud({ note: "stackAgain", coins: 1 }));
    expect(game.get().saved.stackTips).toBe(stackTips - 1);
  });

  it("dashes to a word pointed at twice", async () => {
    const { game, drawn, stage } = visit();
    await game.begin();
    await game.draw({});
    stage().onHud(hud({ words: ["get up", "", "get on"], lane: 1 }));
    game.choose(0);
    expect(drawn.steer).toHaveBeenCalledWith(0);
    stage().onHud(hud({ words: ["get up", "", "get on"], lane: 0 }));
    game.choose(0);
    expect(drawn.move).toHaveBeenCalledWith("jump");
  });

  it("stands still when nobody watches, from its beginning too", async () => {
    const { game, drawn, show } = visit();
    await game.begin();
    await game.draw({});
    show(false);
    expect(game.get().paused).toBe(true);
    game.resume();
    expect(drawn.resume).toHaveBeenCalled();
    const { game: unseen } = visit({ here: false });
    await unseen.begin();
    await unseen.draw({});
    expect(unseen.get().paused).toBe(true);
  });

  it("tells what was missed and what was right, and the record of its level", async () => {
    const { game, stage } = visit();
    await game.begin();
    await game.draw({});
    const [good, bad] = game.get().phrases as [RunPhrase, RunPhrase];
    stage().onMet(good.id, true);
    stage().onMet(bad.id, false);
    const result: RunResult = { won: true, right: 1, gates: 2, best: 1, coins: 0, missed: [bad] };
    stage().onEnd(result);
    expect(game.get()).toMatchObject({ phase: "done", record: true, saved: { best: { [game.level()]: 1 } } });
    expect(game.right().map(({ id }) => id)).toEqual([good.id]);
    expect(game.missed().map(({ id }) => id)).toEqual([bad.id]);
    game.pickTopics([]);
    expect(game.topics()).toEqual([]);
    game.pickTopics(RUN_TOPICS);
    expect(game.topics()).toEqual([...RUN_TOPICS]);
  });
});
