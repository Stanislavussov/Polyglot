// Draws the monster's silly noises as waves, into public/kids/audio. Our own, so no cartoon's sound is borrowed.
// Quieter than the voices: an iPhone ignores `volume`, so the level has to be in the file. Needs ffmpeg.
//   pnpm --filter @polyglot/web kids:sounds
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { KIDS_GOODNIGHT, KIDS_SOUNDS, type KidsSound } from "../src/lib/kids-content.ts";

const OUT = fileURLToPath(new URL("../public/kids/audio", import.meta.url));
const RATE = 24000;
/** About -30 dB on average, some 10 dB under the voices. ffmpeg's loudnorm misjudges sounds this short. */
const LOUDNESS = 0.032;
const TAU = Math.PI * 2;

/** A tone whose pitch follows `hz` over its length; `wave` turns its phase into sound. */
interface Tone {
  at: number;
  length: number;
  hz: (share: number) => number;
  wave?: (phase: number) => number;
  loud?: (share: number) => number;
}

const pluck = (share: number): number => Math.min(1, share * 60) * Math.exp(-5 * share);
const swell = (share: number): number => Math.sin(Math.PI * Math.min(1, share)) ** 0.5;
const kazoo = (phase: number): number => Math.tanh(3 * Math.sin(phase) + Math.sin(2 * phase)) * 0.6;
const bell = (phase: number): number => Math.sin(phase) + 0.35 * Math.sin(phase * 3.9);

function mix(tones: readonly Tone[]): Float64Array {
  const end = Math.max(...tones.map(({ at, length }) => at + length)) + 0.05;
  const sound = new Float64Array(Math.ceil(end * RATE));
  for (const { at, length, hz, wave = Math.sin, loud = pluck } of tones) {
    const count = Math.floor(length * RATE);
    let phase = 0;
    for (let i = 0; i < count; i += 1) {
      const share = i / count;
      phase += (TAU * hz(share)) / RATE;
      const place = Math.floor(at * RATE) + i;
      sound[place] = (sound[place] ?? 0) + wave(phase) * loud(share);
    }
  }
  return sound;
}

/** A mouth: the buzz of a throat through two resonances, which is what makes a vowel. */
const VOWELS = { a: [850, 1500], e: [550, 2100], i: [350, 2700], o: [500, 950], u: [350, 800] } as const;
interface Syllable {
  vowel: keyof typeof VOWELS;
  at: number;
  length: number;
  from: number;
  to: number;
}
function mouth(syllables: readonly Syllable[]): Float64Array {
  const end = Math.max(...syllables.map(({ at, length }) => at + length)) + 0.05;
  const sound = new Float64Array(Math.ceil(end * RATE));
  for (const { vowel, at, length, from, to } of syllables) {
    const count = Math.floor(length * RATE);
    for (const [n, centre] of VOWELS[vowel].entries()) {
      const r = Math.exp((-Math.PI * (n === 0 ? 110 : 160)) / RATE);
      const turn = 2 * r * Math.cos((TAU * centre) / RATE);
      let [one, two, phase] = [0, 0, 0];
      for (let i = 0; i < count; i += 1) {
        const share = i / count;
        phase = (phase + (from + (to - from) * share) / RATE) % 1;
        const next = (1 - 2 * phase) * (1 - r) * swell(share) + turn * one - r * r * two;
        [two, one] = [one, next];
        const place = Math.floor(at * RATE) + i;
        sound[place] = (sound[place] ?? 0) + next * (n === 0 ? 1 : 0.6);
      }
    }
  }
  return sound;
}

const tune = (notes: readonly number[], step: number, length: number, more: Partial<Tone> = {}): Tone[] =>
  notes.map((note, i) => ({ at: i * step, length, hz: () => note, ...more }));

const SOUNDS: Record<KidsSound, () => Float64Array> = {
  // A spring let go: the pitch wobbles, faster and smaller.
  boing: () =>
    mix([{ at: 0, length: 0.9, hz: (s) => 170 + 130 * s + 90 * Math.sin(s * s * 60) * (1 - s), wave: kazoo }]),
  // Up the slide and down again.
  whistle: () =>
    mix([
      { at: 0, length: 0.45, hz: (s) => 600 + 1100 * s * s, loud: swell },
      { at: 0.5, length: 0.6, hz: (s) => 1700 - 1200 * s + 40 * Math.sin(s * 50), loud: swell },
    ]),
  // Little feet running up a xylophone.
  xylophone: () => mix(tune([523, 587, 659, 784, 880, 1047, 1319], 0.08, 0.45, { wave: bell })),
  giggle: () =>
    mouth(
      [560, 620, 580, 540, 500, 450].map((from, i) => ({
        vowel: i % 2 ? "i" : "e",
        at: i * 0.13,
        length: 0.09,
        from,
        to: from * 0.82,
      })),
    ),
  // Nonsense said with feeling.
  babble: () =>
    mouth([
      { vowel: "a", at: 0, length: 0.14, from: 330, to: 420 },
      { vowel: "u", at: 0.18, length: 0.12, from: 420, to: 340 },
      { vowel: "a", at: 0.33, length: 0.12, from: 380, to: 470 },
      { vowel: "o", at: 0.5, length: 0.34, from: 520, to: 300 },
      { vowel: "i", at: 0.88, length: 0.26, from: 400, to: 720 },
    ]),
  // Bubbles: each one jumps up as it bursts.
  bubbles: () =>
    mix(
      [420, 560, 380, 700, 520, 860].map((from, i) => ({
        at: i * 0.11,
        length: 0.09,
        hz: (s) => from * (1 + 1.2 * s),
        loud: swell,
      })),
    ),
  // The sticker comes: a kazoo band and a run of bells over it.
  fanfare: () =>
    mix([
      ...tune([392, 392, 392], 0.13, 0.12, { wave: kazoo, loud: swell }),
      { at: 0.42, length: 0.32, hz: () => 523, wave: kazoo, loud: swell },
      { at: 0.76, length: 0.16, hz: () => 440, wave: kazoo, loud: swell },
      { at: 0.94, length: 0.8, hz: (s) => 587 + 6 * Math.sin(s * 40), wave: kazoo, loud: swell },
      ...tune([1175, 1480, 1760, 2349], 0.1, 0.7, { wave: bell }).map((tone) => ({ ...tone, at: tone.at + 1.1 })),
    ]),
  // Bells going down, slower and slower, as eyes that close.
  goodnight: () =>
    mix(
      [
        [784, 0],
        [659, 0.45],
        [523, 0.95],
        [587, 1.5],
        [440, 2.1],
        [392, 2.8],
        [262, 3.6],
      ].map(([note = 0, at = 0]) => ({ at, length: 1.6, hz: () => note, wave: bell })),
    ),
};

const ids: KidsSound[] = [...KIDS_SOUNDS, KIDS_GOODNIGHT];
for (const id of ids) {
  const sound = SOUNDS[id]();
  const power = sound.reduce((all, value) => all + value * value, 0) / sound.length;
  const input = Buffer.from(Float32Array.from(sound, (value) => (value / Math.sqrt(power)) * LOUDNESS).buffer);
  const raw = ["-f", "f32le", "-ar", String(RATE), "-ac", "1", "-i", "pipe:0"];
  const mp3 = ["-ar", String(RATE), "-b:a", "48k", `${OUT}/${id}.mp3`];
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...raw, ...mp3], { input });
  process.stdout.write(`${id}\n`);
}
