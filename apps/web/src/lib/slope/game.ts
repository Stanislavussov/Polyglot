import type { Monster } from "@polyglot/core/learner-profile";
import { haptic } from "../haptics";
import type { RunSound } from "../phrase-run/sound";
import { loadPainter, type Painter, type Room } from "./painter";
import type { PairKind, WordPair } from "./pairs";
import { columnOf, type Gate, middleOf, Ride, type RideEvent } from "./ride";

export interface SlopeHud {
  done: number;
  total: number;
  /** The open question, or the one just answered while it is still to be read. */
  gate: Gate | null;
  open: boolean;
  /** Just missed, and it will be asked again. */
  back: boolean;
  column: number;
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
  kind: PairKind;
  pairs: readonly WordPair[];
  known: ReadonlySet<string>;
  calm: boolean;
  /** The learner asked the system for less motion. */
  still: boolean;
  sound: RunSound;
  onHud(hud: SlopeHud): void;
  onEnd(result: SlopeResult): void;
}

/** Collisions must not depend on the screen's frame rate. */
const TICK = 1 / 120;
const LONGEST_FRAME = 0.05;
const FAREWELL = 1.1;

export async function startSlope(options: SlopeOptions): Promise<SlopeGame> {
  return new SlopeGame(options, await loadPainter(options.canvas, options.monster, options.kind));
}

export class SlopeGame {
  private readonly ride: Ride;
  private readonly sizes: ResizeObserver;
  private last = 0;
  private paused = false;
  private closed = false;
  private back = false;
  private column = 1;
  private farewell: number | null = null;

  constructor(
    private readonly options: SlopeOptions,
    private readonly painter: Painter,
  ) {
    const { canvas, pairs, known, calm, sound } = options;
    this.ride = new Ride(pairs, { calm, known, on: (event) => this.on(event) });
    sound.prepare(pairs.map(({ id }) => id));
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

  /** Towards a point of the canvas, across. */
  steer(x: number): void {
    if (!this.paused) this.ride.steer(this.painter.across(x));
  }

  choose(column: number): void {
    if (!this.paused) this.ride.steer(middleOf(column));
  }

  hold(way: -1 | 0 | 1): void {
    if (!this.paused) this.ride.hold(way);
  }

  /** False when there is nothing to pause: the ride is over. */
  pause(): boolean {
    if (this.paused || this.closed || this.ride.over) return false;
    this.ride.hold(0);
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
    const column = columnOf(ride.x);
    if (column !== this.column) {
      this.column = column;
      this.tell();
    }
    if (this.farewell === null) return;
    this.farewell -= passed;
    if (this.farewell > 0) return;
    this.farewell = null;
    this.finish();
  };

  private finish(): void {
    const { played, missed, best, total } = this.ride;
    const right = [...played.values()].filter(Boolean).length;
    this.options.onEnd({ pairs: total, right, streak: best, played, missed: [...missed.values()] });
  }

  private tell(): void {
    const { ride, back, column } = this;
    this.options.onHud({ done: ride.done, total: ride.total, gate: ride.gate, open: ride.asking, back, column });
  }

  private on(event: RideEvent): void {
    const { sound, still } = this.options;
    const { ride, painter } = this;
    if (event.type === "end") {
      this.farewell = FAREWELL;
      if (!still) painter.burst(ride, ["right", "chosen"], 30);
      return;
    }
    if (event.type === "crash") {
      sound.tone({ from: 170, to: 60, seconds: 0.25, volume: 0.06, type: "square" });
      if (!still) painter.burst(ride, ["ridge"], 12);
      return;
    }
    const { gate } = event;
    if (event.type === "question") {
      this.back = false;
      if (gate.kind === "meet") sound.say(gate.pair.id);
    } else {
      this.back = event.back;
      this.answered(gate);
    }
    this.tell();
  }

  private answered({ good, kind, pair }: Gate): void {
    const { sound, still } = this.options;
    if (good) {
      sound.tone({ from: 660, seconds: 0.14 });
      sound.tone({ from: 880, seconds: 0.14, after: 0.08 });
      if (!still) this.painter.burst(this.ride, ["right", "chosen"], 16);
    } else if (kind === "ask") sound.tone({ from: 260, to: 140, seconds: 0.3, volume: 0.06, type: "triangle" });
    if (kind === "meet") return;
    haptic(good ? "success" : "error");
    sound.say(pair.id);
  }
}
