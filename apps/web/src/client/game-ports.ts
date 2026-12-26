import type { Monster } from "@polyglot/core/learner-profile";
import type { Meme } from "@polyglot/core/meme-talk";
import type { RunPhrase } from "@polyglot/core/run-phrases";
import type { WordPair } from "@polyglot/core/slope-pairs";
import type { KidsTune } from "../lib/kids-sounds";
import type { MemeMeanings } from "../lib/meme-meanings";
import type { RunHud, RunMove, RunResult } from "../lib/phrase-run/hud";
import type { BagItem } from "../lib/phrase-run/shop";
import type { Room, SlopeHud, SlopeResult } from "../lib/slope/hud";
import type { Family } from "../lib/slope/ride";

// What the games drawn as a moving picture and mixed out of sounds need from outside: a part of `ports.ts`.

/** Where a game is drawn, handed from whoever shows it to whoever draws it: a canvas in a browser. */
export type Surface = object;

export interface Tone {
  from: number;
  to?: number;
  seconds: number;
  volume?: number;
  type?: "sine" | "square" | "triangle";
  after?: number;
}

/** The recordings and the short signals of the run and of the slope. */
export interface GameSound {
  wake: () => void;
  rest: () => void;
  /** Heard at once: a phrase being said stops in the middle. */
  turn: (on: boolean) => void;
  /** Clips on their way when the game begins; one that fails to load is simply not heard. */
  prepare: (clips: readonly string[]) => void;
  /** A phrase is never cut short: what comes meanwhile waits, and only the last of it is said. */
  say: (clip: string) => void;
  /** What the learner asked to hear comes at once, even with the sound of the game off. */
  sayNow: (clip: string) => void;
  hush: () => void;
  tone: (tone: Tone) => void;
  close: () => void;
}

export interface GameSounds {
  /** Inside a tap: iOS lets sound out later only when a finger started it. `speaks`: with the recordings. */
  open: (game: "run" | "slope", how: { speaks: boolean; on: boolean }) => GameSound;
}

/** A game that is being drawn. */
interface Drawn {
  /** False when there is nothing to pause. */
  pause: () => boolean;
  resume: () => void;
  dispose: () => void;
}

export interface RunOptions {
  monster: Monster;
  /** Cities on the way belong to these languages. */
  languages: readonly string[];
  phrases: readonly RunPhrase[];
  calm: boolean;
  /** The first run: one lesson per movement, and time waits for each. */
  teach: boolean;
  /** Three phrases, a first look at the game. */
  short?: boolean;
  threeLives: boolean;
  /** How many more times to say that a stack can be jumped on. */
  stackTips: number;
  /** How many more times to say that a known word can be dashed to. */
  dashTips: number;
  /** From the learner's bag; told in `onSpend` when used. */
  spare: boolean;
  shield: boolean;
  /** How many of the trails are bought. */
  trail: number;
  /** Phrases finished in earlier runs, the longest ago first. */
  met: readonly string[];
  /** Those of them to come first, the longest ago first. */
  missed: readonly string[];
  /** Where on the endless way this run begins. */
  start: number;
  /** The learner asked the system for less motion. */
  still: boolean;
  sound: GameSound;
  onHud: (hud: RunHud) => void;
  /** A phrase is finished, or one of its words was missed; `right` when this run has not missed it. */
  onMet: (phraseId: string, right: boolean) => void;
  /** Coins gathered since the last call: a run left halfway keeps them. */
  onCoins: (count: number) => void;
  onSpend: (item: BagItem) => void;
  onEnd: (result: RunResult) => void;
}

export interface DrawnRun extends Drawn {
  move: (move: RunMove) => void;
  steer: (lane: number) => void;
  hint: () => void;
}

export interface SlopeOptions {
  monster: Monster;
  families: readonly Family[];
  known: ReadonlySet<string>;
  calm: boolean;
  /** The learner asked the system for less motion. */
  still: boolean;
  sound: GameSound;
  onHud: (hud: SlopeHud) => void;
  onEnd: (result: SlopeResult) => void;
}

export interface DrawnSlope extends Drawn {
  jump: () => void;
  makeRoom: (room: Room) => void;
}

/** Whoever draws the games; both fail when a part of them cannot be loaded. */
export interface GameStages {
  run: (surface: Surface, options: RunOptions) => Promise<DrawnRun>;
  slope: (surface: Surface, options: SlopeOptions) => Promise<DrawnSlope>;
}

/** The phrases, pairs and pictures the games bring along: too many to come with the app at once. */
export interface GameBooks {
  phrases: () => Promise<readonly RunPhrase[]>;
  pairs: () => Promise<readonly WordPair[]>;
  memes: () => Promise<readonly Meme[]>;
  /** What they mean, by the id of the meme; empty for a language without such texts and for English. */
  memeMeanings: (lang: string) => Promise<MemeMeanings>;
}

/** The noise of the air and the voice in it. False from whatever speaks: there was nothing to hear. */
export interface RadioSound {
  /** A voice said over and over somewhere on the dial, first from afar. */
  seek: (clip: string) => Promise<boolean>;
  /** 0 is only noise, 1 only the voice. */
  near: (near: number) => void;
  /** The clip alone, without the noise. */
  say: (clip: string) => Promise<boolean>;
  saySlowly: (clip: string) => Promise<boolean>;
  hush: () => void;
  wake: () => void;
  rest: () => void;
  close: () => void;
}

export interface Radios {
  /** Inside a tap: iOS lets sound out later only when a finger started it. */
  open: () => RadioSound;
}

export interface KidsVoice {
  /** Call inside a tap: iOS plays sound later only from an element first started by a finger. */
  unlock: () => void;
  /** Rejects when a clip cannot be loaded: without the voice there is no game. */
  load: (clips: readonly string[]) => Promise<void>;
  /** Says the clips in turn. Resolves when the last one ends or something else is said instead. */
  say: (clips: readonly string[]) => Promise<void>;
  /** A noise behind whatever is said next; nothing waits for it. */
  cheer: (clip: string) => void;
  stop: () => void;
}

export interface KidsMusic {
  /** Call inside a tap: a browser gives sound to a page only after one. */
  unlock: () => void;
  /** Goes on if this tune is playing already. Without its file the game is simply quiet. */
  play: (tune: KidsTune) => void;
  /** Quieter while somebody speaks: the word is what matters. */
  duck: (on: boolean) => void;
  stop: () => void;
}

export interface KidsSounds {
  voice: () => KidsVoice;
  music: () => KidsMusic;
}
