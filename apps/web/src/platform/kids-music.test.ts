/**
 * Spec — the music behind kids mode:
 *
 * 1. A tune loops inside its file, away from the edges, and exactly as long as it was written.
 * 2. It is quieter while somebody speaks, and playing it again does not start it anew.
 * 3. Another tune takes the place of the first; stopping while a file still loads leaves silence.
 * 4. A missing file means no music, never an error.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { KIDS_TUNE_SECONDS } from "../lib/kids-sounds";
import { createKidsMusic } from "./kids-music";

interface Source {
  loop: boolean;
  loopStart: number;
  loopEnd: number;
  stop: ReturnType<typeof vi.fn>;
}
let sources: Source[] = [];
let levels: number[] = [];
const loaded = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  sources = [];
  levels = [];
  vi.stubGlobal(
    "AudioContext",
    class {
      state = "running";
      currentTime = 0;
      resume = async () => undefined;
      decodeAudioData = async () => ({});
      createGain = () => ({
        connect: () => undefined,
        gain: { value: 1, setTargetAtTime: (to: number) => void levels.push(to) },
      });
      createBufferSource = () => {
        const source = { loop: false, loopStart: 0, loopEnd: 0, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
        sources.push(source);
        return source;
      };
    },
  );
  vi.stubGlobal("fetch", async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }));
});
afterEach(() => vi.unstubAllGlobals());

function player() {
  const music = createKidsMusic();
  music.unlock();
  return music;
}

it("loops for as long as the tune was written, inside the file", async () => {
  player().play("space");
  await loaded();
  const [source] = sources;
  expect(source?.loop).toBe(true);
  expect(source?.loopStart).toBeGreaterThan(0);
  expect((source?.loopEnd ?? 0) - (source?.loopStart ?? 0)).toBe(KIDS_TUNE_SECONDS.space);
});

it("steps back for the voice and goes on with the same tune", async () => {
  const music = player();
  music.play("bounce");
  await loaded();
  const [loud = 0] = levels;
  music.duck(true);
  expect(levels.at(-1)).toBeLessThan(loud / 2);
  music.duck(false);
  expect(levels.at(-1)).toBe(loud);
  music.play("bounce");
  await loaded();
  expect(sources).toHaveLength(1);
});

it("changes tunes and does not begin after it was stopped", async () => {
  const music = player();
  music.play("bounce");
  await loaded();
  music.play("jungle");
  await loaded();
  expect(sources).toHaveLength(2);
  expect(sources[0]?.stop).toHaveBeenCalled();
  music.play("disco");
  music.stop();
  await loaded();
  expect(sources).toHaveLength(2);
});

it("stays quiet without its file", async () => {
  vi.stubGlobal("fetch", async () => ({ ok: false }));
  player().play("bounce");
  await loaded();
  expect(sources).toEqual([]);
});
