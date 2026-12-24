import type { Monster } from "@polyglot/core/learner-profile";
import { partnerOf, type WordPair } from "@polyglot/core/slope-pairs";
import { drawMonster } from "../monster-art";
import { monsterPicture, PICTURE_BOX, withColors } from "../monster-picture";
import { type Answer, ground, type Ride, steepness } from "./ride";

/** Draws a ride from the side: snowy hills at sunset. Lengths are the skier's height, up is up. */

const FACES = ["calm", "happy", "yuck"] as const;
type Face = (typeof FACES)[number];
const PICTURE = 384;
const TAU = Math.PI * 2;
/** How far above the snow a lantern hangs, its middle. */
const HANG = 1.95;
/** Where the skier is, across the screen. */
const PLACE = 0.36;
/** The skier, a jump and the hills around them take this much height, and this much of it lies under the skier. */
const TALL = 3.7;
const UNDER = 0.75;
const PATH_STEP = 0.05;
const PATH_LENGTH = 240;
const JOINING = 0.45;
const BODY = 1.15;
/** Between two lanterns of the tail, with their words and without. */
const WORD_GAP = 1.15;
const LIGHT_GAP = 0.28;

const COLORS = {
  sky: "slope-sky",
  glow: "slope-glow",
  sun: "slope-sun",
  peaks: "slope-peaks",
  hills: "slope-hills",
  snow: "slope-snow",
  shade: "slope-shade",
  pine: "slope-pine",
  bark: "slope-bark",
  post: "slope-post",
  lantern: "slope-lantern",
  ink: "candy-ink",
  right: "candy-green",
  wrong: "candy-red",
  paper: "monster-eye",
  ski: "kids-red",
} as const;
type Colors = Record<keyof typeof COLORS, string>;

interface Spot {
  x: number;
  y: number;
}
interface Bit extends Spot {
  vx: number;
  vy: number;
  left: number;
  size: number;
  color: string;
}
interface Passed extends Spot {
  pair: WordPair;
  good: boolean;
}

/** The texts lie over the picture: the skier rides between them. */
export interface Room {
  top: number;
  bottom: number;
}

/** The same number for the same place, every time. */
function chance(place: number): number {
  const wave = Math.sin(place * 12.9898) * 43758.5453;
  return wave - Math.floor(wave);
}
/** The camera goes down with the slope and only half with each hill, so the hills stay visible. */
const eye = (x: number): number => (ground(x) - 0.2 * x) / 2;

export async function loadPainter(canvas: HTMLCanvasElement, monster: Monster): Promise<Painter> {
  const font = getComputedStyle(canvas).fontFamily;
  const [faces] = await Promise.all([
    Promise.all(FACES.map((face) => monsterPicture(monster, drawMonster(monster, face), PICTURE))),
    document.fonts.load(`700 24px ${font}`).catch(() => undefined),
  ]);
  const pictures = Object.fromEntries(FACES.map((face, i) => [face, faces[i]])) as Record<Face, HTMLCanvasElement>;
  return new Painter(canvas, pictures, font);
}

export class Painter {
  room: Room = { top: 0, bottom: 0 };
  private readonly pen: CanvasRenderingContext2D;
  private readonly colors: Colors;
  private path: Spot[] = [];
  private bits: Bit[] = [];
  /** The lantern the skier has just left behind. */
  private passed: Passed | null = null;
  private joining = 0;
  private mood: { face: Face; left: number } | null = null;
  private width = 0;
  private height = 0;
  private unit = 1;
  private lean = 0;
  private spin = 0;
  private dist = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly pictures: Record<Face, HTMLCanvasElement>,
    private readonly font: string,
  ) {
    const pen = canvas.getContext("2d");
    if (!pen) throw new Error("no canvas");
    this.pen = pen;
    this.colors = Object.fromEntries(
      Object.entries(COLORS).map(([name, token]) => [name, withColors(`var(--color-${token})`)]),
    ) as Colors;
  }

  size(width: number, height: number): void {
    const sharp = Math.min(2, window.devicePixelRatio || 1);
    this.width = width;
    this.height = height;
    this.canvas.width = Math.round(width * sharp);
    this.canvas.height = Math.round(height * sharp);
    this.pen.setTransform(sharp, 0, 0, sharp, 0, 0);
  }

  /** `lost`: the tail that has just been broken. */
  answered(ride: Ride, { pair, outcome }: Answer, lost: number, still: boolean): void {
    const y = ground(ride.dist) + HANG;
    if (outcome === "caught") {
      this.joining = JOINING;
      this.mood = { face: "happy", left: 1.2 };
      if (!still) this.burst({ x: ride.dist, y }, ["lantern", "right", "sun"], 18);
      return;
    }
    this.passed = { x: ride.dist, y, pair, good: outcome === "passed" };
    if (outcome !== "wrong") return;
    this.mood = { face: "yuck", left: 1.4 };
    if (still) return;
    for (let i = 0; i < lost; i += 1) this.burst(this.link(i, lost), ["lantern"], 5);
  }

  cheer(ride: Ride): void {
    this.burst({ x: ride.dist, y: ride.y + 1 }, ["lantern", "right", "ski"], 40);
  }

  private burst(from: Spot, colors: readonly (keyof Colors)[], count: number): void {
    for (let i = 0; i < count; i += 1) {
      const way = Math.random() * TAU;
      const speed = 0.6 + Math.random() * 2.2;
      this.bits.push({
        ...from,
        vx: Math.cos(way) * speed,
        vy: Math.sin(way) * speed + 1,
        left: 0.5 + Math.random() * 0.6,
        size: 0.03 + Math.random() * 0.04,
        color: this.colors[colors[i % colors.length] ?? "snow"],
      });
    }
  }

  /** `still`: the learner asked the system for less motion, so nothing turns over and nothing sprays. */
  draw(ride: Ride, dt: number, still: boolean): void {
    const free = Math.max(40, this.height - this.room.top - this.room.bottom);
    this.unit = Math.min(free / TALL, this.width / 4.6, 125);
    this.dist = ride.dist;
    this.remember(ride);
    this.sky();
    this.far();
    this.pines();
    this.snow();
    this.track(ride);
    this.tail(ride, dt);
    if (this.passed) this.lantern(this.passed, this.passed.pair, this.passed.good ? "gone" : "wrong");
    this.skier(ride, dt, still);
    const { word } = ride;
    if (word) this.lantern({ x: word.at, y: ground(word.at) + HANG }, word.pair, word.wanted ? "wanted" : "open");
    if (!still) this.spray(ride, dt);
  }

  private x(at: number): number {
    return this.width * PLACE + (at - this.dist) * this.unit;
  }

  /** The screen's height of a place above or below what the camera looks at. */
  private y(up: number): number {
    // On a tall screen the sky takes two thirds of what is left over.
    const free = this.height - this.room.top - this.room.bottom;
    const spare = Math.max(0, free - TALL * this.unit);
    return this.height - this.room.bottom - spare * 0.35 - UNDER * this.unit - (up - eye(this.dist)) * this.unit;
  }

  private remember({ dist, y }: Ride): void {
    const last = this.path.at(-1);
    if (last && dist - last.x < PATH_STEP) return;
    this.path.push({ x: dist, y });
    if (this.path.length > PATH_LENGTH) this.path.shift();
  }

  private sky(): void {
    const { pen, colors, width, height, unit } = this;
    const sky = pen.createLinearGradient(0, 0, 0, height * 0.8);
    sky.addColorStop(0, colors.sky);
    sky.addColorStop(1, colors.glow);
    pen.fillStyle = sky;
    pen.fillRect(0, 0, width, height);
    const x = width * 0.72;
    const y = this.room.top + (height - this.room.top) * 0.3;
    pen.fillStyle = colors.sun;
    for (const [size, alpha] of [
      [1.5, 0.12],
      [1.05, 0.2],
      [0.7, 1],
    ] as const) {
      pen.globalAlpha = alpha;
      pen.beginPath();
      pen.arc(x, y, unit * size, 0, TAU);
      pen.fill();
    }
    pen.globalAlpha = 1;
  }

  /** Two rows of mountains: the farther, the slower they go by. */
  private far(): void {
    const { pen, colors, width, height, room } = this;
    const open = height - room.top;
    for (const row of [
      { color: colors.peaks, slow: 0.05, base: 0.62, high: 0.34, wide: 210, sharp: true },
      { color: colors.hills, slow: 0.16, base: 0.72, high: 0.16, wide: 260, sharp: false },
    ]) {
      const moved = this.dist * this.unit * row.slow;
      const base = room.top + open * row.base;
      pen.fillStyle = row.color;
      pen.beginPath();
      pen.moveTo(0, height);
      if (row.sharp) {
        const half = row.wide / 2;
        for (let i = Math.floor(moved / half) - 1; i * half - moved < width + row.wide; i += 1) {
          const top = i % 2 === 0 ? 0.55 + chance(i) * 0.45 : chance(i) * 0.25;
          pen.lineTo(i * half - moved, base - top * open * row.high);
        }
      } else {
        for (let x = 0; x <= width + 8; x += 8) {
          const at = (x + moved) / row.wide;
          pen.lineTo(x, base - (0.5 + 0.35 * Math.sin(at * 3.1) + 0.15 * Math.sin(at * 7.3)) * open * row.high);
        }
      }
      pen.lineTo(width + 8, height);
      pen.closePath();
      pen.fill();
    }
  }

  private pines(): void {
    const { pen, colors, unit } = this;
    const step = 1.7;
    const from = this.dist - (this.width * PLACE) / unit - 1;
    for (let i = Math.floor(from / step); i * step < from + this.width / unit + 2; i += 1) {
      if (chance(i) < 0.45) continue;
      const at = (i + chance(i + 0.5) * 0.6) * step;
      const size = unit * (0.75 + chance(i + 0.25) * 0.7);
      const x = this.x(at);
      const y = this.y(ground(at)) + unit * 0.06;
      pen.fillStyle = colors.bark;
      pen.fillRect(x - size * 0.04, y - size * 0.2, size * 0.08, size * 0.2);
      for (const [top, half] of [
        [0.62, 0.28],
        [0.85, 0.22],
        [1.05, 0.15],
      ] as const) {
        pen.fillStyle = colors.pine;
        this.triangle(x, y - top * size, y - (top - 0.47) * size, half * size);
      }
      pen.fillStyle = colors.snow;
      this.triangle(x, y - 1.05 * size, y - 0.9 * size, 0.048 * size);
    }
  }

  private triangle(x: number, top: number, bottom: number, half: number): void {
    const { pen } = this;
    pen.beginPath();
    pen.moveTo(x, top);
    pen.lineTo(x + half, bottom);
    pen.lineTo(x - half, bottom);
    pen.closePath();
    pen.fill();
  }

  private snow(): void {
    const { pen, colors, width, height, unit } = this;
    const left = this.dist - (width * PLACE) / unit;
    const layer = (deep: number): void => {
      pen.beginPath();
      pen.moveTo(0, height);
      for (let x = 0; x <= width + 6; x += 6) pen.lineTo(x, this.y(ground(left + x / unit)) + deep * unit);
      pen.lineTo(width + 6, height);
      pen.closePath();
      pen.fill();
    };
    pen.fillStyle = colors.snow;
    layer(0);
    const shade = pen.createLinearGradient(0, this.y(eye(this.dist)), 0, height);
    shade.addColorStop(0, colors.snow);
    shade.addColorStop(1, colors.shade);
    pen.fillStyle = shade;
    layer(0.12);
    // Bumps lying in the snow show the speed where the hills alone would not.
    pen.fillStyle = colors.shade;
    for (let i = Math.floor(left / 0.8); i * 0.8 < left + width / unit + 1; i += 1) {
      const at = (i + chance(i + 0.7)) * 0.8;
      pen.beginPath();
      pen.ellipse(this.x(at), this.y(ground(at)) + (0.3 + chance(i) * 1.6) * unit, unit * 0.2, unit * 0.035, 0, 0, TAU);
      pen.fill();
    }
  }

  private track({ dist }: Ride): void {
    const { pen, colors, unit } = this;
    pen.strokeStyle = colors.shade;
    pen.lineWidth = unit * 0.045;
    pen.lineCap = "round";
    pen.beginPath();
    let down = false;
    for (const { x, y } of this.path) {
      const touches = x <= dist && y - ground(x) < 0.02;
      if (touches && down) pen.lineTo(this.x(x), this.y(y) + unit * 0.03);
      else if (touches) pen.moveTo(this.x(x), this.y(y) + unit * 0.03);
      down = touches;
    }
    pen.stroke();
  }

  /** Room for the tail: the newest lanterns keep their words as long as the rest still fit as small lights. */
  private spread(count: number): { words: number; gap: number } {
    const room = (this.width * PLACE) / this.unit - 0.55;
    const words = WORD_GAP * this.unit < 76 ? 0 : Math.floor((room - count * LIGHT_GAP) / (WORD_GAP - LIGHT_GAP));
    const kept = Math.min(count, Math.max(0, words));
    return { words: kept, gap: kept > 0 ? LIGHT_GAP : Math.min(0.5, room / Math.max(1, count)) };
  }

  /** The place of a caught lantern: it goes the way the skier went, jumps and all. */
  private link(index: number, count: number): Spot {
    const { words, gap } = this.spread(count);
    const back = index < words ? (index + 0.5) * WORD_GAP : words * WORD_GAP + (index - words + 0.5) * gap;
    const x = this.dist - 0.5 - back;
    const spot = this.path.findLast((point) => point.x <= x);
    return { x, y: (spot?.y ?? ground(x)) + 0.8 };
  }

  private tail({ tail, y }: Ride, dt: number): void {
    const { pen, colors, unit } = this;
    this.joining = Math.max(0, this.joining - dt);
    if (tail.length === 0) return;
    const spots = tail.map((_, i) => this.link(i, tail.length));
    // The newest one is next to the skier; it flies there from where it hung.
    const [first] = spots;
    if (first && this.joining > 0) {
      const share = (this.joining / JOINING) ** 2;
      first.x += (this.dist + 0.2 - first.x) * share;
      first.y += (y + 1.4 - first.y) * share;
    }
    pen.strokeStyle = colors.post;
    pen.lineWidth = Math.max(1.5, unit * 0.02);
    pen.beginPath();
    pen.moveTo(this.x(this.dist), this.y(y + 0.6));
    for (const spot of spots) pen.lineTo(this.x(spot.x), this.y(spot.y));
    pen.stroke();
    const { words } = this.spread(tail.length);
    [...tail].reverse().forEach((pair, i) => {
      const spot = spots[i];
      if (!spot) return;
      if (i < words)
        this.plate(this.x(spot.x), this.y(spot.y), partnerOf(pair), WORD_GAP * unit - 6, 13, colors.lantern);
      else this.ball(this.x(spot.x), this.y(spot.y), unit * 0.13);
    });
  }

  private ball(x: number, y: number, size: number): void {
    const { pen, colors } = this;
    pen.fillStyle = colors.lantern;
    pen.globalAlpha = 0.3;
    pen.beginPath();
    pen.arc(x, y, size * 1.7, 0, TAU);
    pen.fill();
    pen.globalAlpha = 1;
    pen.beginPath();
    pen.arc(x, y, size, 0, TAU);
    pen.fill();
    pen.strokeStyle = colors.post;
    pen.lineWidth = 1.5;
    pen.stroke();
  }

  /** A word on paper, in two lines when one is too long. Returns half its height. */
  private plate(x: number, y: number, text: string, widest: number, letters: number, color: string): number {
    const { pen, colors } = this;
    const pad = letters * 0.6;
    pen.font = `700 ${letters}px ${this.font}`;
    const lines = pen.measureText(text).width + pad * 2 > widest ? halves(text) : [text];
    const wide = Math.max(...lines.map((line) => pen.measureText(line).width));
    const fit = Math.min(1, (widest - pad * 2) / wide);
    const size = letters * fit;
    const half = (wide * fit) / 2 + pad;
    const high = (lines.length * size * 1.15) / 2 + pad * 0.55;
    pen.fillStyle = color;
    pen.strokeStyle = colors.post;
    pen.lineWidth = 2;
    pen.beginPath();
    pen.roundRect(x - half, y - high, half * 2, high * 2, Math.min(high, 12));
    pen.fill();
    pen.stroke();
    pen.fillStyle = colors.ink;
    pen.font = `700 ${size}px ${this.font}`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    lines.forEach((line, i) => {
      pen.fillText(line, x, y + (i - (lines.length - 1) / 2) * size * 1.15 + 1);
    });
    return high;
  }

  private lantern(at: Spot, pair: WordPair, state: "open" | "wanted" | "gone" | "wrong"): void {
    const { pen, colors, unit } = this;
    const x = this.x(at.x);
    if (x < -unit * 2 || x > this.width + unit * 2) return;
    const y = this.y(at.y);
    if (state === "open" || state === "wanted") {
      pen.fillStyle = colors.lantern;
      for (const size of [0.95, 0.7]) {
        pen.globalAlpha = 0.2;
        pen.beginPath();
        pen.arc(x, y, unit * size, 0, TAU);
        pen.fill();
      }
    }
    pen.globalAlpha = state === "gone" ? 0.5 : 1;
    const letters = Math.max(15, Math.min(24, unit * 0.24));
    const widest = Math.min(210, Math.max(110, unit * 2));
    const half = this.plate(x, y, partnerOf(pair), widest, letters, state === "wrong" ? colors.wrong : colors.lantern);
    pen.fillStyle = colors.post;
    pen.fillRect(x - unit * 0.1, y - half - unit * 0.05, unit * 0.2, unit * 0.05);
    pen.fillRect(x - unit * 0.07, y + half, unit * 0.14, unit * 0.05);
    if (state === "wanted") {
      // The jump is on its way: the press is answered at once, though the skier takes off only near the word.
      pen.fillStyle = colors.paper;
      this.triangle(x, y + half + unit * 0.12, y + half + unit * 0.3, unit * 0.13);
    }
    pen.globalAlpha = 1;
  }

  private skier(ride: Ride, dt: number, still: boolean): void {
    const { pen, colors, unit } = this;
    const { air, over } = ride;
    // Standing on the snow the skis follow it; in the air they come level.
    const slant = air ? -0.12 : -Math.atan(steepness(ride.dist));
    this.lean += (slant - this.lean) * Math.min(1, dt * 11);
    this.spin = air && !ride.word && !ride.answer && !still ? this.spin + dt * 8.5 : 0;
    if (this.mood) {
      this.mood.left -= dt;
      if (this.mood.left <= 0) this.mood = null;
    }
    const x = this.x(ride.dist);
    const high = ride.y - ground(ride.dist);
    pen.globalAlpha = 0.22 / (1 + high);
    pen.fillStyle = colors.post;
    pen.beginPath();
    pen.ellipse(
      x,
      this.y(ground(ride.dist)) + unit * 0.04,
      unit * 0.45,
      unit * 0.06,
      -Math.atan(steepness(ride.dist)),
      0,
      TAU,
    );
    pen.fill();
    pen.globalAlpha = 1;
    pen.save();
    pen.translate(x, this.y(ride.y));
    pen.rotate(this.lean);
    if (this.spin > 0) {
      pen.translate(0, -unit * 0.5);
      pen.rotate(-Math.min(this.spin, TAU));
      pen.translate(0, unit * 0.5);
    }
    this.skis(unit);
    this.scarf(ride.dist, unit, still, "behind");
    const size = unit * BODY;
    // The drawing's feet are not at its lower edge.
    const sole = ((52 - PICTURE_BOX.y) / PICTURE_BOX.size) * size;
    pen.save();
    pen.rotate(0.1);
    pen.drawImage(
      this.pictures[over ? "happy" : (this.mood?.face ?? "calm")],
      -size / 2,
      -sole - unit * 0.1,
      size,
      size,
    );
    pen.restore();
    this.scarf(ride.dist, unit, still, "around");
    pen.restore();
    if (ride.head && !over && this.spin === 0) this.held(ride, x);
  }

  /** The word the skier rides with, on a small sign in front. */
  private held(ride: Ride, x: number): void {
    const { pen, colors, unit } = this;
    const letters = Math.max(15, Math.min(24, unit * 0.23));
    pen.font = `700 ${letters}px ${this.font}`;
    // Its left edge, not its middle, keeps clear of the face, however long the word.
    const signX = x + unit * 0.38 + letters * 0.6 + pen.measureText(ride.head).width / 2;
    const y = this.y(ride.y + 0.62);
    pen.strokeStyle = colors.post;
    pen.lineWidth = unit * 0.05;
    pen.lineCap = "round";
    pen.beginPath();
    pen.moveTo(x + unit * 0.3, this.y(ride.y + 0.35));
    pen.lineTo(signX, y);
    pen.stroke();
    this.plate(signX, y, ride.head, unit * 1.4, letters, colors.paper);
  }

  private skis(unit: number): void {
    const { pen, colors } = this;
    pen.lineCap = "round";
    pen.lineJoin = "round";
    pen.strokeStyle = colors.post;
    pen.lineWidth = unit * 0.035;
    pen.beginPath();
    pen.moveTo(-unit * 0.2, -unit * 0.42);
    pen.lineTo(-unit * 0.78, -unit * 0.16);
    pen.stroke();
    pen.fillStyle = colors.post;
    for (const foot of [-0.2, 0.1]) pen.fillRect(unit * foot, -unit * 0.16, unit * 0.17, unit * 0.14);
    pen.strokeStyle = colors.ski;
    pen.lineWidth = unit * 0.06;
    pen.beginPath();
    pen.moveTo(-unit * 0.62, -unit * 0.02);
    pen.lineTo(unit * 0.62, -unit * 0.02);
    pen.quadraticCurveTo(unit * 0.76, -unit * 0.03, unit * 0.8, -unit * 0.16);
    pen.stroke();
  }

  private scarf(dist: number, unit: number, still: boolean, part: "behind" | "around"): void {
    const { pen, colors } = this;
    const wave = still ? 0 : Math.sin(dist * 5);
    pen.strokeStyle = colors.ski;
    pen.lineCap = "round";
    pen.lineWidth = unit * 0.09;
    pen.beginPath();
    if (part === "behind") {
      pen.moveTo(-unit * 0.25, -unit * 0.33);
      pen.bezierCurveTo(
        -unit * 0.5,
        -unit * (0.36 + wave * 0.08),
        -unit * 0.62,
        -unit * (0.42 - wave * 0.1),
        -unit * 0.86,
        -unit * (0.42 + wave * 0.08),
      );
    } else {
      pen.moveTo(-unit * 0.27, -unit * 0.31);
      pen.quadraticCurveTo(0, -unit * 0.2, unit * 0.3, -unit * 0.27);
    }
    pen.stroke();
  }

  private spray(ride: Ride, dt: number): void {
    const { pen, unit } = this;
    if (!ride.air && !ride.over && Math.random() < dt * 40)
      this.bits.push({
        x: ride.dist - 0.5,
        y: ride.y + 0.03,
        vx: -0.4 + Math.random() * ride.swift * 0.5,
        vy: 0.5 + Math.random() * 0.9,
        left: 0.35 + Math.random() * 0.3,
        size: 0.025 + Math.random() * 0.035,
        color: this.colors.snow,
      });
    this.bits = this.bits.filter(({ left }) => left > 0);
    for (const bit of this.bits) {
      bit.left -= dt;
      bit.vy -= 4 * dt;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      pen.globalAlpha = Math.max(0, Math.min(1, bit.left * 3));
      pen.fillStyle = bit.color;
      pen.beginPath();
      pen.arc(this.x(bit.x), this.y(bit.y), bit.size * unit, 0, TAU);
      pen.fill();
    }
    pen.globalAlpha = 1;
  }
}

/** Two lines of about the same length; one word stays whole. */
function halves(text: string): string[] {
  const words = text.split(" ");
  if (words.length < 2) return [text];
  const cuts = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
  const longer = (lines: string[]): number => Math.max(...lines.map((line) => line.length));
  return cuts.reduce((best, cut) => (longer(cut) < longer(best) ? cut : best));
}
