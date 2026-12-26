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
const REACH = 2;
/** Two voices never sound at once: between them there is always noise. */
const APART = 2 * REACH;
const EDGE = 1.5;
/** How many voices are on the air, wave by wave. Four is all that the dial holds. */
const VOICES: readonly number[] = [3, 3, 3, 4, 4, 4];

export interface Voice {
  phrase: RunPhrase;
  /** Where it is on the dial. */
  at: number;
}

export interface Wave {
  /** What the wanted voice says. */
  phrase: RunPhrase;
  /** Where the wanted voice is on the dial. */
  at: number;
  /** Everyone on the air, the wanted one among them, from the low end of the dial. */
  voices: readonly Voice[];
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

/** The one voice that is heard here, if any. */
export function tunedTo(voices: readonly Voice[], at: number): { voice: Voice | undefined; near: number } {
  const voice = voices.find((one) => nearness(at, one.at) > 0);
  return { voice, near: voice ? nearness(at, voice.at) : 0 };
}

/** "hold": near enough to make out every word, and to intercept. */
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

/** The word that tells a phrase from everything else on the air. */
export const keyWord = (words: readonly string[]): string =>
  words.reduce((longest, word) => (word.length > longest.length ? word : longest));

/** What can be read of a voice when nothing can be heard: its longest words, and at best about half of them. */
export function glimpse(words: readonly string[], near: number): string {
  const count = Math.round(near * Math.ceil(words.length / 2));
  const byLength = words.map((_, i) => i).sort((a, b) => (words[b] as string).length - (words[a] as string).length);
  const seen = new Set(byLength.slice(0, count));
  return words
    .map((word, i) => (seen.has(i) ? word : "…"))
    .filter((word, i, all) => word !== "…" || all[i - 1] !== "…")
    .join(" ");
}

/** One translation inside the other, in any language: "He gave it away" cannot be told from "He gave it away by chance". */
const meanTheSame = (a: RunPhrase, b: RunPhrase): boolean =>
  Object.entries(a.hints).some(([code, hint]) => {
    const [one, other] = [hint.toLowerCase(), (b.hints[code] ?? "").toLowerCase()];
    return other !== "" && (one.includes(other) || other.includes(one));
  });

/** Who else is on the air: first those who share a word with the wanted voice, so that one word caught by chance does not give it away. */
function luresFor(wanted: RunPhrase, others: readonly RunPhrase[], count: number, random: Random): RunPhrase[] {
  const wordsOf = (phrase: RunPhrase): string[] => phraseWords(fullPhrase(phrase)).map(key);
  const said = wordsOf(wanted);
  const own = keyWord(said);
  const shares = (phrase: RunPhrase): boolean => wordsOf(phrase).some((word) => word.length > 3 && said.includes(word));
  return shuffled(others, random)
    .filter((phrase) => !wordsOf(phrase).includes(own) && !meanTheSame(phrase, wanted))
    .sort((a, b) => Number(shares(b)) - Number(shares(a)))
    .slice(0, count);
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

/** Places on the dial, from its low end, spread by chance but never closer than two voices may be. */
function placesFor(count: number, random: Random): number[] {
  const spare = DIAL.high - DIAL.low - 2 * EDGE - APART * (count - 1);
  return Array.from({ length: count }, () => random() * spare)
    .sort((a, b) => a - b)
    .map((shift, i) => Math.round((DIAL.low + EDGE + i * APART + shift) * 10) / 10);
}

export function dealWaves(all: readonly RunPhrase[], knowledge: Knowledge, day: number, random: Random): Wave[] {
  const chosen = choosePhrases(all, knowledge, day, random);
  const others = all.filter((phrase) => fitsRadio(phrase) && !chosen.includes(phrase));
  let hand: number = DIAL.middle;
  return chosen.map((phrase, i) => {
    const lures = luresFor(phrase, others, (VOICES[i] as number) - 1, random);
    const places = placesFor(lures.length + 1, random);
    // The knob has to be turned: the wanted voice is never where the hand already is.
    const at = shuffled(places, random).find((place) => nearness(hand, place) === 0) as number;
    hand = at;
    const left = [...lures];
    const voices = places.map((place) => ({ at: place, phrase: place === at ? phrase : (left.pop() as RunPhrase) }));
    const words = phraseWords(fullPhrase(phrase));
    const tiles = [
      ...words.map((text) => ({ text, decoy: false })),
      ...decoysFor(words, random).map((text) => ({ text, decoy: true })),
    ];
    return { phrase, at, voices, words, tiles: shuffled(tiles, random).map((tile, index) => ({ ...tile, index })) };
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
