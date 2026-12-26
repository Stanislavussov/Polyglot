import { fullPhrase, phraseWords, type RunPhrase } from "@polyglot/core/run-phrases";
import { type KidsKnowledge as Knowledge, toRepeat } from "../kids-memory";
import { SOUND_ALIKES } from "./sound-alikes";

type Random = () => number;

/** The ends of the dial, in megahertz. */
export const DIAL = { low: 88, high: 108, middle: 98 } as const;
export const WAVES_PER_GAME = 6;
/** A phrase that came back takes at most this many places: every game brings something new too. */
const REPEATS_PER_GAME = 3;
const DECOYS_PER_WAVE = 2;
/** Two words are no puzzle, and more than nine do not stay in the ear. */
const WORDS = { least: 3, most: 9 };

/** How far from a wave its voice is first heard, in megahertz. */
const REACH = 2.4;
/** The hand turns the knob for a while before a voice comes, but never the whole dial. */
const JUMP = { least: 4, most: 9 };

export interface Wave {
  phrase: RunPhrase;
  /** Where the voice is on the dial. */
  at: number;
  /** The words that were said, in order. */
  words: readonly string[];
  /** Those words and the ones that only sound like them, mixed. */
  tiles: readonly Tile[];
}

export interface Tile {
  index: number;
  text: string;
  /** Only sounds like a word of the phrase. */
  decoy: boolean;
}

export type Signal = "noise" | "someone" | "close" | "hold";

/** 1 on the wave, 0 where only the noise is heard. */
export const nearness = (at: number, wave: number): number => Math.max(0, 1 - Math.abs(at - wave) / REACH);

/** "hold": near enough, the wave is caught if the hand rests here. */
export function signalOf(near: number): Signal {
  if (near === 0) return "noise";
  if (near < 0.45) return "someone";
  return near < 0.88 ? "close" : "hold";
}

/** One press of a button or of an arrow key: wide steps through the noise, never so wide that a voice is stepped over. */
export function stepAt(near: number): number {
  if (near === 0) return 1;
  return near < 0.45 ? 0.5 : 0.25;
}

export const onDial = (at: number): number => Math.min(DIAL.high, Math.max(DIAL.low, at));

function shuffled<T>(items: readonly T[], random: Random): T[] {
  const mixed = [...items];
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [mixed[i], mixed[j]] = [mixed[j] as T, mixed[i] as T];
  }
  return mixed;
}

const key = (word: string): string => word.toLowerCase();

const ALIKE: ReadonlyMap<string, readonly string[]> = (() => {
  const alike = new Map<string, string[]>();
  for (const group of SOUND_ALIKES.map((line) => line.split(" ")))
    for (const word of group)
      alike.set(key(word), [...(alike.get(key(word)) ?? []), ...group.filter((other) => other !== word)]);
  return alike;
})();

/** One look-alike each for some words of the phrase; the short words between them ("in", "he") only when nothing else is left. */
export function decoysFor(words: readonly string[], random: Random): string[] {
  const taken = new Set(words.map(key));
  const decoys: string[] = [];
  for (const word of shuffled(words, random).sort((a, b) => Number(b.length > 3) - Number(a.length > 3))) {
    const decoy = shuffled(ALIKE.get(key(word)) ?? [], random).find((other) => !taken.has(key(other)));
    if (!decoy) continue;
    taken.add(key(decoy));
    decoys.push(decoy);
    if (decoys.length === DECOYS_PER_WAVE) break;
  }
  return decoys;
}

export function fitsRadio(phrase: RunPhrase): boolean {
  const { length } = phraseWords(fullPhrase(phrase));
  return length >= WORDS.least && length <= WORDS.most;
}

/** What it is time to hear again, then what was never heard, then what was heard longest ago. */
function choosePhrases(all: readonly RunPhrase[], knowledge: Knowledge, day: number, random: Random): RunPhrase[] {
  const fitting = new Map(all.filter(fitsRadio).map((phrase) => [phrase.id, phrase]));
  const due = toRepeat(knowledge, day)
    .flatMap((id) => fitting.get(id) ?? [])
    .slice(0, REPEATS_PER_GAME);
  const rest = shuffled([...fitting.values()], random)
    .filter((phrase) => !due.includes(phrase))
    .sort((a, b) => (knowledge[a.id]?.due ?? 0) - (knowledge[b.id]?.due ?? 0));
  return shuffled([...due, ...rest].slice(0, WAVES_PER_GAME), random);
}

/** A place on the dial far enough from where the hand is now, and not at its very end. */
function nextPlace(from: number, random: Random): number {
  const jump = JUMP.least + random() * (JUMP.most - JUMP.least);
  const up = random() < 0.5;
  const fits = (at: number): boolean => at > DIAL.low + 1 && at < DIAL.high - 1;
  const place = from + (up ? jump : -jump);
  return Math.round((fits(place) ? place : from - (up ? jump : -jump)) * 10) / 10;
}

export function dealWaves(all: readonly RunPhrase[], knowledge: Knowledge, day: number, random: Random): Wave[] {
  let at: number = DIAL.middle;
  return choosePhrases(all, knowledge, day, random).map((phrase) => {
    at = nextPlace(at, random);
    const words = phraseWords(fullPhrase(phrase));
    const tiles = [
      ...words.map((text) => ({ text, decoy: false })),
      ...decoysFor(words, random).map((text) => ({ text, decoy: true })),
    ];
    return { phrase, at, words, tiles: shuffled(tiles, random).map((tile, index) => ({ ...tile, index })) };
  });
}

/** What to say about an answer: words that were not said come first, for the rest cannot be judged with them in it. */
export type Verdict = "right" | "decoy" | "short" | "order";

export function judge(wave: Wave, answer: readonly Tile[]): Verdict {
  if (answer.some(({ decoy }) => decoy)) return "decoy";
  if (answer.length < wave.words.length) return "short";
  // By the text, not the tile: the two "the" of a phrase are the same word.
  return answer.every(({ text }, i) => text === wave.words[i]) ? "right" : "order";
}
