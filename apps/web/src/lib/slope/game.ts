import type { Monster } from "@polyglot/core/learner-profile";
import { haptic } from "../haptics";
import type { RunSound } from "../phrase-run/sound";
import { loadPainter, type Painter, type Room } from "./painter";
import type { WordPair } from "./pairs";
import { type Answer, type Family, Ride, type RideEvent, type Word } from "./ride";

export interface SlopeHud {
  done: number;
  total: number;
  /** The word the skier holds. */
  head: string;
  /** The word on its way, or null. */
  word: Word | null;
  /** The last answer, still to be read while no word is on its way. */
  answer: Answer | null;
}

export interface SlopeResult {
  pairs: number;
  right: number;
  streak: number;
  played: ReadonlyMap<string, boolean>;
  missed: readonly WordPair[];
}

export interface SlopeOptions {
  canvas: HTMLCanvasElement;
  monster: Monster;
  families: readonly Family[];
  known: ReadonlySet<string>;
  calm: boolean;
  /** The learner asked the system for less motion. */
  still: boolean;
  sound: RunSound;
  onHud(hud: SlopeHud): void;
  onEnd(result: SlopeResult): void;
}

/** What happens must not depend on the screen's frame rate. */
const TICK = 1 / 120;
const LONGEST_FRAME = 0.05;
const FAREWELL = 1.1;

export async function startSlope(options: SlopeOptions): Promise<SlopeGame> {
  return new SlopeGame(options, await loadPainter(options.canvas, options.monster));
}

export class SlopeGame {
  private readonly ride: Ride;
  private readonly sizes: ResizeObserver;
  private last = 0;
  private paused = false;
  private closed = false;
  private farewell: number | null = null;

  constructor(
    private readonly options: SlopeOptions,
    private readonly painter: Painter,
  ) {
    const { canvas, families, known, calm, sound } = options;
    this.ride = new Ride(families, { calm, known, on: (event) => this.on(event) });
    sound.prepare(families.flatMap(({ partners, strangers }) => [...partners, ...strangers].map(({ id }) => id)));
    const fit = (): void => {
      if (canvas.clientWidth === 0 || canvas.clientHeight === 0) return;
      painter.size(canvas.clientWidth, canvas.clientHeight);
      // Resizing empties a canvas, and a paused game draws no frame of its own.
      painter.draw(this.ride, 0, options.still);
    };
    this.sizes = new ResizeObserver(fit);
    this.sizes.observe(canvas);
    fit();
    this.tell();
    requestAnimationFrame(this.frame);
  }

  set room(room: Room) {
    this.painter.room = room;
  }

  jump(): void {
    if (this.paused) return;
    this.ride.jump();
    this.tell();
  }

  /** False when there is nothing to pause: the ride is over. */
  pause(): boolean {
    if (this.paused || this.closed || this.ride.over) return false;
    this.paused = true;
    this.options.sound.rest();
    return true;
  }

  resume(): void {
    this.paused = false;
    this.last = 0;
    this.options.sound.wake();
  }

  dispose(): void {
    this.closed = true;
    this.sizes.disconnect();
  }

  private readonly frame = (now: number): void => {
    if (this.closed) return;
    requestAnimationFrame(this.frame);
    const passed = Math.min((now - (this.last || now)) / 1000, LONGEST_FRAME);
    this.last = now;
    if (this.paused || document.hidden) return;
    const { ride, painter, options } = this;
    const ticks = Math.max(1, Math.ceil(passed / TICK));
    for (let i = 0; i < ticks && !ride.over; i += 1) ride.tick(passed / ticks);
    painter.draw(ride, passed, options.still);
    if (this.farewell === null) return;
    this.farewell -= passed;
    if (this.farewell > 0) return;
    this.farewell = null;
    this.finish();
  };

  private finish(): void {
    const { played, missed, best } = this.ride;
    const right = [...played.values()].filter(Boolean).length;
    this.options.onEnd({ pairs: played.size, right, streak: best, played, missed: [...missed.values()] });
  }

  private tell(): void {
    const { done, total, head, word, answer } = this.ride;
    // A copy: the ride changes its word in place, and the page compares.
    this.options.onHud({ done, total, head, word: word && { ...word }, answer });
  }

  private on(event: RideEvent): void {
    const { sound, still } = this.options;
    const { ride, painter } = this;
    if (event.type === "jump") sound.tone({ from: 320, to: 620, seconds: 0.18, volume: 0.05 });
    else if (event.type === "head") sound.tone({ from: 520, to: 780, seconds: 0.25, volume: 0.05 });
    else if (event.type === "end") {
      this.farewell = FAREWELL;
      if (!still) painter.cheer(ride);
    } else if (event.type === "word" && ride.word?.kind === "meet") sound.say(ride.word.pair.id);
    else if (event.type === "answer") this.answered(event.answer, event.lost);
    this.tell();
  }

  private answered(answer: Answer, lost: number): void {
    const { sound, still } = this.options;
    const { outcome, kind, pair } = answer;
    this.painter.answered(this.ride, answer, lost, still);
    if (outcome === "caught") {
      sound.tone({ from: 660, seconds: 0.14 });
      sound.tone({ from: 880, seconds: 0.14, after: 0.08 });
    } else if (outcome !== "passed" && kind === "ask")
      sound.tone({ from: 260, to: 140, seconds: 0.3, volume: 0.06, type: "triangle" });
    if (kind === "meet") return;
    haptic(outcome === "caught" || outcome === "passed" ? "success" : "error");
    sound.say(pair.id);
  }
}
