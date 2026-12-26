/**
 * Spec — saying a word after it was answered in a word game:
 *
 * 1. The word is said once it is loaded; a word prepared or said before is not asked for again.
 * 2. Only the latest word is heard: one still on its way when the next is answered stays silent.
 * 3. Nothing is asked for or heard with the sound off, or on a plan without pronunciation.
 * 4. Turned off in the middle of a word, the voice stops at once; turned on, it is unlocked inside that very press.
 * 5. A word that fails to load is silent, breaks nothing and is tried again next time.
 * 6. Where the word is the question, the caller learns when it starts and that it was heard to its end, or that it was
 *    not heard: sound off, no such plan, a failed load, a sound the browser refused, another word said instead.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { keptIn } from "../../test/client-of";
import type { AudioAccess } from "../lib/types";
import { createGameSwitches, type GameSwitches } from "./game-switches";
import { createGameVoice } from "./game-voice";
import type { Speakers } from "./ports";

const audio = vi.fn();
const starterAudio = vi.fn();
const heard: string[] = [];
const player: { blocked: boolean; end: () => void } = { blocked: false, end: () => undefined };
const speakers: Speakers = {
  open: () => ({
    unlock: () => void heard.push("unlocked"),
    async play(sound, onOver) {
      if (player.blocked) throw new Error("no tap");
      heard.push((sound as unknown as { name: string }).name);
      player.end = onOver;
    },
    stop() {
      heard.push("stopped");
      player.end();
    },
  }),
};

const blob = (name: string) => ({ name }) as unknown as Blob;
const word = (entryId: number) => ({ entryId, lang: "de" });
let gameSwitches: GameSwitches;
const voice = (access: AudioAccess = "ok") =>
  createGameVoice({ api: { audio, starterAudio }, gameSwitches, speakers }, () => access);

beforeEach(() => {
  heard.length = 0;
  Object.assign(player, { blocked: false, end: () => undefined });
  gameSwitches = createGameSwitches({ storage: keptIn(new Map()) });
  audio.mockReset().mockImplementation(async (id: number) => blob(`entry-${id}`));
  starterAudio.mockReset().mockImplementation(async (id: string) => blob(`starter-${id}`));
});

describe("game voice", () => {
  it("says a saved and a ready-made word, asking for each once", async () => {
    const game = voice();
    game.prepare(word(1));
    await game.say(word(1));
    await game.say({ entryId: null, starterId: "tree", lang: "de" });
    await game.say(word(1));
    expect(heard).toEqual(["entry-1", "starter-tree", "entry-1"]);
    expect(audio).toHaveBeenCalledTimes(1);
  });

  it("says only the latest word when an earlier one is still on its way", async () => {
    let arrive: (made: Blob) => void = () => undefined;
    audio.mockImplementationOnce(() => new Promise<Blob>((resolve) => (arrive = resolve)));
    const game = voice();
    const slow = game.say(word(1));
    await game.say(word(2));
    arrive(blob("entry-1"));
    await slow;
    expect(heard).toEqual(["entry-2"]);
  });

  it.each(["locked", "off"] as const)("asks for nothing when pronunciation is %s", async (access) => {
    const game = voice(access);
    game.unlock();
    game.prepare(word(1));
    await game.say(word(1));
    expect(audio).not.toHaveBeenCalled();
    expect(heard).toEqual([]);
  });

  it("is silent once turned off", async () => {
    const game = voice();
    gameSwitches.turn("voice", false);
    await game.say(word(1));
    expect(audio).not.toHaveBeenCalled();
  });

  it("falls silent at once when it is turned off, and is unlocked in the press that turns it on", async () => {
    const game = voice();
    await game.say(word(1));
    gameSwitches.turn("voice", false);
    expect(heard).toEqual(["entry-1", "stopped"]);
    gameSwitches.turn("voice", true);
    expect(heard.at(-1)).toBe("unlocked");
    game.close();
    gameSwitches.turn("voice", false);
    expect(heard.filter((sound) => sound === "stopped")).toHaveLength(2);
  });

  it("stays silent when a word fails to load and tries it again later", async () => {
    audio.mockRejectedValueOnce(new Error("offline"));
    const game = voice();
    await game.say(word(1));
    expect(heard).toEqual([]);
    await game.say(word(1));
    expect(heard).toEqual(["entry-1"]);
  });

  it("tells when an asked word starts and when it was heard to its end", async () => {
    const steps: string[] = [];
    const told = voice()
      .hear(word(1), () => steps.push("starts"))
      .then((whole) => steps.push(`heard: ${whole}`));
    await vi.waitFor(() => expect(steps).toEqual(["starts"]));
    player.end();
    await told;
    expect(steps).toEqual(["starts", "heard: true"]);
  });

  it("tells that an asked word was not heard", async () => {
    const starts = vi.fn();
    expect(await voice("locked").hear(word(1), starts)).toBe(false);
    audio.mockRejectedValueOnce(new Error("offline"));
    const game = voice();
    expect(await game.hear(word(1), starts)).toBe(false);
    player.blocked = true;
    expect(await game.hear(word(1), starts)).toBe(false);
    player.blocked = false;
    gameSwitches.turn("voice", false);
    expect(await game.hear(word(1), starts)).toBe(false);
    expect(starts).not.toHaveBeenCalled();
  });

  it("does not count a word cut short by another one as heard", async () => {
    const game = voice();
    const starts = vi.fn();
    const cut = game.hear(word(1), starts);
    await vi.waitFor(() => expect(starts).toHaveBeenCalled());
    await game.say(word(2));
    expect(await cut).toBe(false);
  });
});
