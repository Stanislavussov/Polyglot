// Plays the tunes of kids mode on drawn instruments, into public/kids/music. Our own melodies: nothing to license.
// Needs ffmpeg.
//   pnpm --filter @polyglot/web kids:music
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { KIDS_TUNE_SECONDS, KIDS_TUNES, type KidsTune } from "../src/lib/kids-sounds.ts";
import { TUNE_MARGIN_SECONDS } from "../src/platform/kids-music.ts";

const OUT = fileURLToPath(new URL("../public/kids/music", import.meta.url));
const RATE = 32000;
const TAU = Math.PI * 2;
const BARS = 16;
const STEPS = 8;
/** Average level; the player turns it down further, and more while the monster speaks. */
const LOUDNESS = 0.08;

type Instrument = (seconds: number, hz: number) => number;

const fade = (t: number, speed: number): number => Math.min(1, t * 400) * Math.exp(-t * speed);
// The same noise in every run, so the files change only when the music does.
let seed = 7;
const noise = (): number => {
  seed = (seed * 16807) % 2147483647;
  return (seed / 2147483647) * 2 - 1;
};

const marimba: Instrument = (t, hz) =>
  Math.sin(TAU * hz * t) * fade(t, 7) + 0.3 * Math.sin(TAU * hz * 4 * t) * fade(t, 22);
const bells: Instrument = (t, hz) =>
  Math.sin(TAU * hz * t) * fade(t, 4) + 0.25 * Math.sin(TAU * hz * 2.76 * t) * fade(t, 9);
const ukulele: Instrument = (t, hz) =>
  [1, 0.5, 0.3, 0.16].reduce((all, loud, n) => all + loud * Math.sin(TAU * hz * (n + 1) * t) * fade(t, 6 + n * 4), 0);
const whistle: Instrument = (t, hz) =>
  Math.sin(TAU * hz * t + 0.25 * Math.sin(TAU * 5.5 * t)) * Math.min(1, t * 25) * Math.exp(-t * 3.2);
const bass: Instrument = (t, hz) => Math.tanh(1.6 * Math.sin(TAU * hz * t)) * fade(t, 4.5);
const pad: Instrument = (t, hz) =>
  (Math.sin(TAU * hz * t) + 0.5 * Math.sin(TAU * hz * 1.004 * t)) * Math.min(1, t * 2.5) * Math.exp(-t * 0.9);
const kick: Instrument = (t) => Math.sin(TAU * (48 * t + 5 * (1 - Math.exp(-t * 28)))) * fade(t, 11);
const clap: Instrument = (t) => noise() * fade(t, 26);
const shaker: Instrument = (t) => noise() * fade(t, 60);
const bongo: Instrument = (t, hz) => Math.sin(TAU * (hz * t + 1.2 * (1 - Math.exp(-t * 40)))) * fade(t, 14);

const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
/** "A4" is 440 Hz. */
function pitch(name: string): number {
  const at = NOTES.indexOf(name.slice(0, -1));
  if (at < 0) throw new Error(`Not a note: ${name}`);
  return 440 * 2 ** ((at - 9) / 12 + Number(name.at(-1)) - 4);
}
/** Bars of eight steps: a note, or a dot for silence. */
const bars = (text: string): string[][] => text.split("|").map((bar) => bar.trim().split(/\s+/));

interface Tune {
  /** Three notes a bar, four bars in turn; the first is the bass. `B` is the third quarter of the tune. */
  chords: { A: string[][]; B: string[][] };
  /** Four bars each, in the same places. */
  melody: { A: string[][]; B: string[][]; lead: Instrument; second: Instrument };
  comp: { play: Instrument; steps: readonly number[]; loud: number; broken?: true };
  bassSteps: readonly number[];
  drums: readonly { play: Instrument; steps: readonly number[]; loud: number; hz?: number }[];
  /** How late the second of two steps comes: 0 is straight. */
  swing: number;
}

const ALL = [0, 1, 2, 3, 4, 5, 6, 7];
const TUNES: Record<KidsTune, Tune> = {
  // A walk in the sun: ukulele on the off-beats and somebody whistling.
  bounce: {
    chords: {
      A: [
        ["C4", "E4", "G4"],
        ["A3", "C4", "E4"],
        ["F3", "A3", "C4"],
        ["G3", "B3", "D4"],
      ],
      B: [
        ["F3", "A3", "C4"],
        ["C4", "E4", "G4"],
        ["D4", "F4", "A4"],
        ["G3", "B3", "D4"],
      ],
    },
    melody: {
      A: bars("G5 . E5 . G5 A5 . G5 | E5 . C5 . D5 E5 . . | F5 . A5 . G5 F5 . E5 | D5 . G5 . . . . ."),
      B: bars("A5 . . F5 A5 . C6 . | G5 . . E5 G5 . . . | F5 E5 D5 . F5 . A5 . | G5 . D5 . B4 . . ."),
      lead: whistle,
      second: bells,
    },
    comp: { play: ukulele, steps: [2, 5, 6], loud: 0.3 },
    bassSteps: [0, 4],
    drums: [
      { play: kick, steps: [0, 4], loud: 0.7 },
      { play: shaker, steps: ALL, loud: 0.09 },
      { play: clap, steps: [2, 6], loud: 0.13 },
    ],
    swing: 0.28,
  },
  // Wooden bars and hand drums, five notes only, so nothing ever clashes.
  jungle: {
    chords: {
      A: [
        ["G3", "D4", "G4"],
        ["G3", "D4", "G4"],
        ["E3", "B3", "E4"],
        ["D3", "A3", "D4"],
      ],
      B: [
        ["C4", "E4", "G4"],
        ["G3", "D4", "G4"],
        ["C4", "E4", "G4"],
        ["D3", "A3", "D4"],
      ],
    },
    melody: {
      A: bars("D5 . G5 G5 . E5 D5 . | B4 . D5 . . D5 E5 . | G5 . E5 D5 . B4 A4 . | A4 B4 D5 . . . . ."),
      B: bars("E5 . E5 G5 . A5 G5 . | D5 . B4 D5 . . . . | E5 . G5 A5 . G5 E5 . | D5 . . A4 D5 . . ."),
      lead: marimba,
      second: whistle,
    },
    comp: { play: marimba, steps: [1, 3, 6], loud: 0.24 },
    bassSteps: [0, 3, 4],
    drums: [
      { play: bongo, steps: [0, 3, 6], loud: 0.4, hz: 150 },
      { play: bongo, steps: [2, 5, 7], loud: 0.28, hz: 235 },
      { play: shaker, steps: [1, 3, 5, 7], loud: 0.1 },
    ],
    swing: 0.12,
  },
  // A monster on a dance floor.
  disco: {
    chords: {
      A: [
        ["D4", "F4", "A4"],
        ["G3", "B3", "D4"],
        ["C4", "E4", "G4"],
        ["A3", "C4", "E4"],
      ],
      B: [
        ["F3", "A3", "C4"],
        ["G3", "B3", "D4"],
        ["A3", "C4", "E4"],
        ["G3", "B3", "D4"],
      ],
    },
    melody: {
      A: bars("A5 . A5 . F5 . A5 . | G5 . . D5 . D5 G5 . | E5 . G5 . E5 . C5 . | E5 . . . A4 C5 E5 ."),
      B: bars("C6 . . A5 . . F5 . | B5 . . G5 . . D5 . | C6 . A5 . E5 . A5 . | G5 . . . . . . ."),
      lead: bells,
      second: ukulele,
    },
    comp: { play: ukulele, steps: [1, 3, 5, 7], loud: 0.2 },
    bassSteps: [0, 2, 3, 5, 6],
    drums: [
      { play: kick, steps: [0, 2, 4, 6], loud: 0.75 },
      { play: clap, steps: [2, 6], loud: 0.2 },
      { play: shaker, steps: [1, 3, 5, 7], loud: 0.13 },
    ],
    swing: 0,
  },
  // Floating between the stars, the calm one.
  space: {
    chords: {
      A: [
        ["F3", "A3", "C4"],
        ["D4", "F4", "A4"],
        ["A#3", "D4", "F4"],
        ["C4", "E4", "G4"],
      ],
      B: [
        ["A#3", "D4", "F4"],
        ["C4", "E4", "G4"],
        ["A3", "C4", "E4"],
        ["D4", "F4", "A4"],
      ],
    },
    melody: {
      A: bars("C6 . . A5 . . F5 . | A5 . . . D5 . F5 . | D5 . F5 . A#5 . A5 . | G5 . . . . . . ."),
      B: bars("F5 . . A#5 . . D6 . | C6 . . G5 . . E5 . | A5 . . E5 . . C5 . | D5 . F5 . A5 . . ."),
      lead: bells,
      second: whistle,
    },
    comp: { play: marimba, steps: ALL, loud: 0.17, broken: true },
    bassSteps: [0, 5],
    drums: [
      { play: kick, steps: [0], loud: 0.5 },
      { play: shaker, steps: [2, 6], loud: 0.09 },
    ],
    swing: 0,
  },
};

/** Written round and round: what rings on at the end is already there at the beginning, so the join is not heard. */
function perform(tune: Tune, seconds: number): Float64Array {
  const sound = new Float64Array(seconds * RATE);
  const step = seconds / BARS / STEPS;
  const place = (bar: number, at: number): number => (bar * STEPS + at + (at % 2 ? tune.swing : 0)) * step;
  const hit = (from: number, length: number, play: Instrument, loud: number, hz = 0): void => {
    const start = Math.floor(from * RATE);
    for (let i = 0; i < length * RATE; i += 1) {
      const to = (start + i) % sound.length;
      sound[to] = (sound[to] ?? 0) + play(i / RATE, hz) * loud;
    }
  };
  for (let bar = 0; bar < BARS; bar += 1) {
    // The tune grows: melody and beat, then claps, then another part on another instrument, then all of them.
    const quarter = Math.floor(bar / 4);
    const part = quarter === 2 ? "B" : "A";
    const chord = (tune.chords[part][bar % 4] as string[]).map(pitch);
    const [root = 0] = chord;
    if (quarter > 1) for (const hz of chord) hit(place(bar, 0), 3, pad, 0.05, hz);
    for (const at of tune.comp.steps) {
      if (tune.comp.broken)
        hit(place(bar, at), 1, tune.comp.play, tune.comp.loud, (chord[[0, 1, 2, 1][at % 4] ?? 0] ?? 0) * 2);
      else for (const hz of chord) hit(place(bar, at), 0.8, tune.comp.play, tune.comp.loud / 2, hz);
    }
    const low = root > 200 ? root / 4 : root / 2;
    for (const at of tune.bassSteps)
      hit(place(bar, at), 0.9, bass, 0.32, at === tune.bassSteps.at(-1) ? low * 1.5 : low);
    tune.drums.forEach(({ play, steps, loud, hz }, n) => {
      if (n === tune.drums.length - 1 && quarter === 0) return;
      for (const at of steps) hit(place(bar, at), 0.4, play, loud, hz);
    });
    (tune.melody[part][bar % 4] as string[]).forEach((note, at) => {
      if (note === ".") return;
      hit(place(bar, at), 1.2, part === "B" ? tune.melody.second : tune.melody.lead, 0.3, pitch(note));
      if (quarter === 3) hit(place(bar, at), 1, tune.melody.second, 0.1, pitch(note) / 2);
    });
  }
  return sound;
}

mkdirSync(OUT, { recursive: true });
for (const id of KIDS_TUNES) {
  const tune = perform(TUNES[id], KIDS_TUNE_SECONDS[id]);
  const power = Math.sqrt(tune.reduce((all, value) => all + value * value, 0) / tune.length);
  // A little of the other end on each side: MP3 adds silence of its own, and the player loops well inside it.
  const margin = Math.floor(TUNE_MARGIN_SECONDS * RATE);
  const round = Float32Array.from({ length: tune.length + 2 * margin }, (_, i) =>
    Math.tanh(((tune[(i - margin + tune.length) % tune.length] ?? 0) / power) * LOUDNESS),
  );
  const raw = ["-f", "f32le", "-ar", String(RATE), "-ac", "1", "-i", "pipe:0"];
  const mp3 = ["-ar", String(RATE), "-b:a", "64k", `${OUT}/${id}.mp3`];
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...raw, ...mp3], { input: Buffer.from(round.buffer) });
  process.stdout.write(`${id}\n`);
}
