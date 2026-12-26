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

const { audio, starterAudio, heard } = vi.hoisted(() => ({
  audio: vi.fn(),
  starterAudio: vi.fn(),
  heard: [] as string[],
}));
vi.mock("../platform/api", () => ({ api: { audio, starterAudio } }));

import { effectScope } from "vue";
import { createGameVoice, useGameVoice } from "./game-voice";
import type { AudioAccess } from "./types";
import { gameVoiceOn } from "./word-game-settings";

const player: { blocked: boolean; end: () => void } = { blocked: false, end: () => undefined };
class FakeAudio {
  src = "";
  paused = true;
  onended: (() => void) | null = null;
  onpause: (() => void) | null = null;
  async play() {
    if (player.blocked) throw new DOMException("no tap", "NotAllowedError");
    heard.push(this.src);
    this.paused = false;
    player.end = () => {
      this.paused = true;
      this.onended?.();
    };
  }
  pause() {
    heard.push("stopped");
    this.paused = true;
    this.onpause?.();
  }
}

const blob = (name: string) => ({ name }) as unknown as Blob;
const word = (entryId: number) => ({ entryId, lang: "de" });
const voice = (access: AudioAccess = "ok") => createGameVoice(() => access);

beforeEach(() => {
  heard.length = 0;
  player.blocked = false;
  gameVoiceOn.value = true;
  vi.stubGlobal("Audio", FakeAudio);
  vi.spyOn(URL, "createObjectURL").mockImplementation((made) => (made as unknown as { name: string }).name);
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
    gameVoiceOn.value = false;
    await game.say(word(1));
    expect(audio).not.toHaveBeenCalled();
  });

  it("falls silent at once when it is turned off, and is unlocked in the press that turns it on", async () => {
    const scope = effectScope();
    const game = scope.run(() => useGameVoice(() => "ok")) as ReturnType<typeof useGameVoice>;
    await game.say(word(1));
    gameVoiceOn.value = false;
    expect(heard).toEqual(["entry-1", "stopped"]);
    gameVoiceOn.value = true;
    expect(heard.at(-1)).toMatch(/^data:audio/);
    scope.stop();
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
    gameVoiceOn.value = false;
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
