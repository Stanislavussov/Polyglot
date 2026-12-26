/**
 * Spec — "Wave" (what the screen shows is pinned in `test/screens/radio.test.ts`):
 *
 * 1. The sound is opened inside the tap. A knob swept past a wave catches nothing, a hand resting on it does.
 * 2. A phrase counts as known only at the first try and without the answer, and it is kept at once.
 * 3. A recording that did not come makes this wave a silent one; the next is tried with sound again.
 * 4. A hidden page is quiet, and everything ends with the screen.
 */
import type { RunPhrase } from "@polyglot/core/run-phrases";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientOf, keptIn } from "../../test/client-of";
import type { Tile } from "../lib/radio/radio";
import { createRadioGame } from "./radio-game";
import { loadRadio } from "./radio-store";

const PHRASES = ["bread", "milk", "rice", "soup", "fish", "salt", "corn", "meat"].map((word) => ({
  id: word,
  level: "A1",
  topic: "sentence",
  parts: ["We eat ", [word, "sand"], " at home."],
  hints: { ru: `${word} по-русски` },
})) as unknown as readonly RunPhrase[];

function visit(heard = async () => true) {
  const storage = keptIn(new Map());
  const sound = {
    seek: vi.fn(heard),
    say: vi.fn(heard),
    saySlowly: vi.fn(heard),
    near: vi.fn(),
    hush: vi.fn(),
    wake: vi.fn(),
    rest: vi.fn(),
    close: vi.fn(),
  };
  let show: (here: boolean) => void = () => undefined;
  const open = vi.fn(() => sound);
  const client = clientOf({
    storage,
    radios: { open },
    gameBooks: { phrases: async () => PHRASES },
    presence: {
      here: () => true,
      follow: (listener: typeof show) => {
        show = listener;
        return () => undefined;
      },
      onReturn: () => () => undefined,
    },
    requests: { send: async () => null },
  });
  const game = client.open(createRadioGame);
  game.pickLevel("A1");
  return { game, open, sound, storage, show: (here: boolean) => show(here) };
}
type Game = ReturnType<typeof visit>["game"];

const waveOf = (game: Game) => {
  const wave = game.wave();
  if (!wave) throw new Error("nothing is on the air");
  return wave;
};
async function catchWave(game: Game) {
  game.tune(waveOf(game).at);
  await vi.advanceTimersByTimeAsync(1000);
}
function rightTiles(game: Game): Tile[] {
  const { tiles, words } = waveOf(game);
  const left = [...tiles];
  return words.map(
    (word) =>
      left.splice(
        left.findIndex((tile) => tile.text === word && !tile.decoy),
        1,
      )[0] as Tile,
  );
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("a game of waves", () => {
  it("opens the sound inside the tap and catches only where the hand rests", async () => {
    const { game, open } = visit();
    const begun = game.begin();
    expect(open).toHaveBeenCalledOnce();
    await begun;
    const { at } = waveOf(game);
    game.tune(at);
    await vi.advanceTimersByTimeAsync(300);
    game.tune(at + 10);
    await vi.advanceTimersByTimeAsync(2000);
    expect(game.get().stage).toBe("seek");
    await catchWave(game);
    expect(game.get()).toMatchObject({ stage: "build", at });
  });

  it("knows a phrase only at the first try and without the answer, and keeps it at once", async () => {
    const { game, storage } = visit();
    await game.begin();
    await catchWave(game);
    const first = waveOf(game).phrase.id;
    game.place(rightTiles(game));
    game.check();
    expect(game.get().stage).toBe("caught");
    expect(loadRadio(storage).known[first]?.good).toBe(1);
    game.next();
    await catchWave(game);
    const second = waveOf(game).phrase.id;
    game.place(rightTiles(game).slice(0, 1));
    game.check();
    expect(game.message()).not.toBe("");
    game.place(rightTiles(game));
    game.check();
    expect(loadRadio(storage).known[second]?.good).toBe(0);
    game.next();
    await catchWave(game);
    const third = waveOf(game).phrase.id;
    game.giveUp();
    expect(game.get().shown).toBe(true);
    expect(loadRadio(storage).known[third]?.good).toBe(0);
    expect(game.right().map(({ id }) => id)).toEqual([first]);
    expect(game.missed().map(({ id }) => id)).toEqual(expect.arrayContaining([second, third]));
  });

  it("plays a wave whose recording did not come in silence, and tries the next one with sound", async () => {
    let comes = false;
    const { game, sound } = visit(async () => comes);
    await game.begin();
    await vi.advanceTimersByTimeAsync(0);
    expect(game.mute()).toBe(true);
    expect(sound.hush).toHaveBeenCalled();
    await catchWave(game);
    game.giveUp();
    comes = true;
    game.next();
    await vi.advanceTimersByTimeAsync(0);
    expect(game.mute()).toBe(false);
  });

  it("is quiet in a hidden page, and ends with the screen", async () => {
    const { game, sound, show } = visit();
    await game.begin();
    show(false);
    expect(sound.rest).toHaveBeenCalled();
    show(true);
    expect(sound.wake).toHaveBeenCalled();
    game.tune(waveOf(game).at);
    game.stop();
    await vi.advanceTimersByTimeAsync(2000);
    expect(sound.close).toHaveBeenCalled();
    expect(game.get().stage).toBe("seek");
  });
});
