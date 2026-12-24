import type { Monster } from "@polyglot/core/learner-profile";
import { drawMonster } from "../monster-art";
import { monsterPicture, PICTURE_BOX, withColors } from "../monster-picture";
import type { PairKind } from "./pairs";
import { type Gate, middleOf, type Ride, TRICK, type Tree } from "./ride";

/**
 * Draws a ride from above: the hero looks at the learner and comes down the screen, the gates rise to meet it. Lengths are
 * the slope's own unit, half its width.
 */

const FACES = ["calm", "happy", "yuck"] as const;
type Face = (typeof FACES)[number];
const PICTURE = 384;
const HERO = 0.44;
const COLUMN = 2 / 3;
const TRAIL_STEP = 0.035;
const TRAIL_LENGTH = 70;
const TAU = Math.PI * 2;
/** Wider than this the slope stops growing and its edges show. */
const WIDEST = 672;

const COLORS = {
  snow: "slope-snow",
  ridge: "slope-ridge",
  track: "slope-track",
  road: "slope-road",
  stripe: "slope-stripe",
  verge: "slope-verge",
  pine: "slope-pine",
  bark: "slope-bark",
  post: "slope-post",
  paper: "monster-eye",
  ink: "candy-ink",
  chosen: "candy-yellow",
  right: "candy-green",
  wrong: "candy-red",
  shadow: "monster-shadow",
  ski: "kids-red",
  board: "kids-purple",
  cone: "monster-ginger",
} as const;
type Colors = Record<keyof typeof COLORS, string>;

interface Mark {
  x: number;
  at: number;
  /** In the air nothing touches the snow. */
  drawn: boolean;
}
interface Flake {
  x: number;
  at: number;
  vx: number;
  vy: number;
  left: number;
  color: string;
}

/** The texts lie over the picture: the hero rides between them. */
export interface Room {
  top: number;
  bottom: number;
}

export async function loadPainter(canvas: HTMLCanvasElement, monster: Monster, kind: PairKind): Promise<Painter> {
  const font = getComputedStyle(canvas).fontFamily;
  const [faces] = await Promise.all([
    Promise.all(FACES.map((face) => monsterPicture(monster, drawMonster(monster, face), PICTURE))),
    document.fonts.load(`700 24px ${font}`).catch(() => undefined),
  ]);
  const pictures = Object.fromEntries(FACES.map((face, i) => [face, faces[i]])) as Record<Face, HTMLCanvasElement>;
  return new Painter(canvas, pictures, kind, font);
}

export class Painter {
  room: Room = { top: 0, bottom: 0 };
  private readonly pen: CanvasRenderingContext2D;
  private readonly colors: Colors;
  private trail: Mark[] = [];
  private flakes: Flake[] = [];
  private width = 0;
  private height = 0;
  private scale = 1;
  private lean = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly pictures: Record<Face, HTMLCanvasElement>,
    private readonly kind: PairKind,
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
    this.scale = Math.min(width, WIDEST) / 2;
    this.canvas.width = Math.round(width * sharp);
    this.canvas.height = Math.round(height * sharp);
    this.pen.setTransform(sharp, 0, 0, sharp, 0, 0);
  }

  /** Where on the slope a point of the canvas is, across. */
  across(x: number): number {
    return (x - this.width / 2) / this.scale;
  }

  burst(ride: Ride, colors: readonly ("right" | "chosen" | "ridge" | "wrong")[], count: number): void {
    for (let i = 0; i < count; i += 1) {
      const way = Math.random() * TAU;
      const speed = 0.5 + Math.random() * 1.4;
      this.flakes.push({
        x: ride.x,
        at: ride.dist,
        vx: Math.cos(way) * speed,
        vy: Math.sin(way) * speed,
        left: 0.4 + Math.random() * 0.4,
        color: this.colors[colors[i % colors.length] ?? "ridge"],
      });
    }
  }

  /** `still`: the learner asked the system for less motion, so no trick is turned and nothing sprays. */
  draw(ride: Ride, dt: number, still: boolean): void {
    this.leaveTrail(ride);
    const { pen } = this;
    const heroY = this.heroY();
    const y = (at: number): number => heroY + (at - ride.dist) * this.scale;
    pen.clearRect(0, 0, this.width, this.height);
    this.ground(ride.dist, heroY);
    this.tracks(y);
    const seen = ride.trees
      .filter(({ at }) => y(at) > -this.scale && y(at) < this.height + this.scale)
      .sort((a, b) => a.at - b.at);
    for (const tree of seen) if (tree.at <= ride.dist) this.obstacle(tree, y(tree.at));
    const { gate } = ride;
    const flags = gate && y(gate.at) > -80 && y(gate.at) < this.height + 80 ? gate : null;
    if (flags && flags.at <= ride.dist) this.gate(flags, y(flags.at));
    this.hero(ride, heroY, dt, still);
    for (const tree of seen) if (tree.at > ride.dist) this.obstacle(tree, y(tree.at));
    if (flags && flags.at > ride.dist) this.gate(flags, y(flags.at));
    if (!still) this.spray(ride, dt, y);
  }

  private get free(): number {
    return Math.max(0, this.height - this.room.top - this.room.bottom);
  }

  /** What stands on the slope is drawn smaller where the texts leave little height: a phone on its side. */
  private get things(): number {
    return this.scale * Math.min(1, Math.max(0.35, this.free / (this.scale * 1.1)));
  }

  private heroY(): number {
    return this.room.top + Math.max(this.things * HERO * 0.62, this.free * 0.34);
  }

  private x(across: number): number {
    return this.width / 2 + across * this.scale;
  }

  private ground(dist: number, heroY: number): void {
    const { pen, colors, width, height, scale } = this;
    const street = this.kind === "collocation";
    pen.fillStyle = street ? colors.verge : colors.snow;
    pen.fillRect(0, 0, width, height);
    const left = this.x(-1);
    if (street) {
      pen.fillStyle = colors.road;
      pen.fillRect(left, 0, scale * 2, height);
      pen.fillStyle = colors.stripe;
    } else {
      pen.fillStyle = colors.ridge;
      if (left > 1) {
        pen.fillRect(0, 0, left, height);
        pen.fillRect(left + scale * 2, 0, left, height);
      }
    }
    // Marks that stand on the ground are what makes the speed visible.
    const step = street ? 0.7 : 0.55;
    const first = Math.floor((dist - heroY / scale) / step) - 1;
    for (let i = first; (i * step - dist) * scale + heroY < height + scale; i += 1) {
      const top = heroY + (i * step - dist) * scale;
      if (street) {
        for (const lane of [-1 / 3, 1 / 3]) pen.fillRect(this.x(lane) - scale * 0.012, top, scale * 0.024, scale * 0.3);
      } else {
        const wave = Math.sin(i * 12.9898) * 43758.5453;
        const place = (wave - Math.floor(wave)) * 1.7 - 0.85;
        pen.beginPath();
        pen.ellipse(this.x(place), top, scale * 0.17, scale * 0.03, 0, 0, TAU);
        pen.fill();
      }
    }
  }

  private leaveTrail({ x, dist, trick }: Ride): void {
    const last = this.trail.at(-1);
    if (last && dist - last.at < TRAIL_STEP) return;
    this.trail.push({ x, at: dist, drawn: trick <= 0 });
    if (this.trail.length > TRAIL_LENGTH) this.trail.shift();
  }

  private tracks(y: (at: number) => number): void {
    const { pen, colors, scale } = this;
    // Wheels leave nothing on a street.
    if (this.kind === "collocation") return;
    pen.strokeStyle = colors.track;
    pen.lineWidth = scale * 0.032;
    pen.lineCap = "round";
    for (const side of [-1, 1]) {
      pen.beginPath();
      let down = false;
      for (const mark of this.trail) {
        if (mark.drawn && down) pen.lineTo(this.x(mark.x + side * 0.06), y(mark.at));
        else if (mark.drawn) pen.moveTo(this.x(mark.x + side * 0.06), y(mark.at));
        down = mark.drawn;
      }
      pen.stroke();
    }
  }

  private shadow(x: number, y: number, width: number, height: number): void {
    const { pen } = this;
    pen.globalAlpha = 0.16;
    pen.fillStyle = this.colors.shadow;
    pen.beginPath();
    pen.ellipse(x, y, width, height, 0, 0, TAU);
    pen.fill();
    pen.globalAlpha = 1;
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

  /** A pine on the snow, a traffic cone on the street. */
  private obstacle(tree: Tree, y: number): void {
    const { pen, colors } = this;
    const s = this.things * tree.size;
    const x = this.x(tree.x);
    this.shadow(x, y, s * 0.13, s * 0.04);
    pen.save();
    pen.translate(x, y);
    if (tree.hit) pen.rotate(0.35);
    if (this.kind === "collocation") {
      pen.fillStyle = colors.cone;
      pen.fillRect(-s * 0.1, -s * 0.03, s * 0.2, s * 0.04);
      this.triangle(0, -s * 0.27, -s * 0.02, s * 0.075);
      pen.fillStyle = colors.stripe;
      pen.fillRect(-s * 0.04, -s * 0.14, s * 0.08, s * 0.04);
    } else {
      pen.fillStyle = colors.bark;
      pen.fillRect(-s * 0.025, -s * 0.09, s * 0.05, s * 0.1);
      for (const [top, half] of [
        [-0.28, 0.15],
        [-0.38, 0.12],
        [-0.47, 0.085],
      ] as const) {
        pen.fillStyle = colors.pine;
        this.triangle(0, top * s, (top + 0.2) * s, half * s);
      }
      pen.fillStyle = colors.snow;
      this.triangle(0, -0.47 * s, -0.4 * s, 0.03 * s);
    }
    pen.restore();
  }

  private gate(gate: Gate, y: number): void {
    const { pen, colors, scale, things } = this;
    const height = Math.max(30, things * 0.17);
    const poles = things * 0.16;
    const right = gate.pair.words[0];
    gate.words.forEach((word, column) => {
      const middle = this.x(middleOf(column));
      const half = (COLUMN * scale) / 2 - 3;
      const shown = gate.kind === "meet" || gate.passed !== null;
      const good = shown && word === right;
      const bad = gate.passed === column && !good && gate.kind === "ask";
      pen.fillStyle = colors.post;
      for (const side of [-1, 1])
        pen.fillRect(middle + side * (half - 3) - 2.5, y - poles - height / 2, 5, poles + height / 2);
      pen.globalAlpha = shown && !good && !bad ? 0.55 : 1;
      pen.fillStyle = good ? colors.right : bad ? colors.wrong : colors.paper;
      pen.beginPath();
      pen.roundRect(middle - half, y - poles - height, half * 2, height, 10);
      pen.fill();
      pen.globalAlpha = 1;
      pen.lineWidth = 2;
      pen.strokeStyle = colors.post;
      pen.stroke();
      pen.fillStyle = colors.ink;
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      // The mark as well as the colour says which one was right.
      const text = good ? `✓ ${word}` : bad ? `✕ ${word}` : word;
      const letters = height * 0.56;
      pen.font = `700 ${letters}px ${this.font}`;
      const wide = pen.measureText(text).width;
      if (wide > half * 2 - 12) pen.font = `700 ${(letters * (half * 2 - 12)) / wide}px ${this.font}`;
      pen.fillText(text, middle, y - poles - height / 2 + 1);
    });
  }

  private hero(ride: Ride, y: number, dt: number, still: boolean): void {
    const { pen, colors, things } = this;
    const x = this.x(ride.x);
    const share = ride.trick > 0 ? 1 - ride.trick / TRICK : 0;
    const lift = Math.sin(share * Math.PI) * things * 0.2;
    this.lean += (ride.vx * -0.16 - this.lean) * Math.min(1, dt * 12);
    const size = things * HERO;
    this.shadow(x, y + size * 0.36, size * 0.34, size * 0.09);
    // Just crashed, and safe for a moment.
    if (ride.safe > 0 && !still) pen.globalAlpha = Math.sin(ride.safe * 30) > 0 ? 1 : 0.45;
    pen.save();
    pen.translate(x, y - lift);
    pen.rotate(this.lean + (still ? 0 : share * TAU));
    this.gear(size);
    const face: Face = ride.safe > 0 ? "yuck" : ride.trick > 0 || ride.over ? "happy" : "calm";
    pen.drawImage(this.pictures[face], -size / 2, -size / 2, size, size);
    if (this.kind === "phrasal") {
      pen.strokeStyle = colors.post;
      pen.lineWidth = size * 0.035;
      for (const side of [-1, 1]) {
        pen.beginPath();
        pen.moveTo(side * size * 0.33, 0);
        pen.lineTo(side * size * 0.45, size * 0.36);
        pen.stroke();
      }
    }
    pen.restore();
    pen.globalAlpha = 1;
  }

  /** Under the monster's feet, where its drawing ends. */
  private gear(size: number): void {
    const { pen, colors } = this;
    const sole = ((52 - PICTURE_BOX.y) / PICTURE_BOX.size - 0.5) * size;
    if (this.kind === "phrasal") {
      // Boots, then skis seen from the front: long, spread a little, with their tips towards the learner.
      pen.fillStyle = colors.post;
      for (const side of [-1, 1])
        pen.fillRect(side * size * 0.15 - size * 0.065, sole - size * 0.04, size * 0.13, size * 0.1);
      pen.fillStyle = colors.ski;
      for (const side of [-1, 1]) {
        pen.save();
        pen.translate(side * size * 0.15, sole + size * 0.06);
        pen.rotate(side * -0.14);
        pen.beginPath();
        pen.roundRect(-size * 0.05, -size * 0.06, size * 0.1, size * 0.34, [
          size * 0.02,
          size * 0.02,
          size * 0.05,
          size * 0.05,
        ]);
        pen.fill();
        pen.restore();
      }
      return;
    }
    pen.fillStyle = colors.post;
    for (const side of [-1, 1])
      pen.fillRect(side * size * 0.24 - size * 0.05, sole + size * 0.02, size * 0.1, size * 0.12);
    pen.fillStyle = colors.board;
    pen.beginPath();
    pen.roundRect(-size * 0.38, sole - size * 0.03, size * 0.76, size * 0.09, size * 0.045);
    pen.fill();
  }

  private spray(ride: Ride, dt: number, y: (at: number) => number): void {
    const { pen, scale } = this;
    if (this.kind === "phrasal" && ride.trick <= 0 && Math.abs(ride.vx) > 0.5 && Math.random() < dt * 60)
      this.burst(ride, ["ridge"], 1);
    this.flakes = this.flakes.filter(({ left }) => left > 0);
    for (const flake of this.flakes) {
      flake.left -= dt;
      flake.x += flake.vx * dt;
      flake.at += flake.vy * dt;
      pen.globalAlpha = Math.max(0, Math.min(1, flake.left * 3));
      pen.fillStyle = flake.color;
      pen.beginPath();
      pen.arc(this.x(flake.x), y(flake.at), scale * 0.022, 0, TAU);
      pen.fill();
    }
    pen.globalAlpha = 1;
  }
}
