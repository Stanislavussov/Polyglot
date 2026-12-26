import * as THREE from "three";
import type { Gate, PassedGate } from "../../../lib/phrase-run/run";
import { curved, Kit, LANE, SHAPE } from "./kit";

const WIDTH = 512;
const HEIGHT = 264;
const DARK = "#10243a";
const LOOK = {
  idle: ["#ffffff", DARK],
  chosen: ["#ffcf33", DARK],
  right: ["#1f7d47", "#ffffff"],
  wrong: ["#c23420", "#ffffff"],
} as const;
type Look = keyof typeof LOOK;

interface Board {
  context: CanvasRenderingContext2D | null;
  map: THREE.CanvasTexture;
  shown: string;
}

/** An arch over the way with one word above each lane. */
export class GateBoards {
  readonly group = new THREE.Group();
  private readonly boards: Board[];

  constructor(private readonly font: string) {
    const kit = new Kit();
    for (const x of [-1.5, -0.5, 0.5, 1.5]) {
      kit.add(SHAPE.box, "#26384d", x * LANE, 2.1, 0, 0.16, 4.2, 0.3);
      kit.add(SHAPE.ball, "#ffcf33", x * LANE, 4.32, 0, 0.36, 0.36, 0.36);
    }
    kit.add(SHAPE.box, "#26384d", 0, 4.12, 0, LANE * 3 + 0.1, 0.16, 0.3);
    this.group.add(kit.mesh());
    this.boards = [-1, 0, 1].map((lane) => this.board(lane));
    this.group.visible = false;
  }

  show(gate: Gate | null, dist: number, lane: number): void {
    this.group.visible = gate?.open === true;
    if (!gate) return;
    this.group.position.z = dist - gate.at;
    gate.words.forEach((word, i) => {
      this.write(i, word, i === lane ? "chosen" : "idle");
    });
  }

  /** The gate just run through, with its answer. */
  showAnswer(gate: PassedGate | null, dist: number): void {
    this.group.visible = gate !== null && dist - gate.at < 9;
    if (!gate) return;
    this.group.position.z = dist - gate.at;
    gate.words.forEach((word, i) => {
      this.write(i, word, word === gate.right ? "right" : i === gate.lane ? "wrong" : "idle");
    });
  }

  private board(lane: number): Board {
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const paint = new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, fog: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(LANE - 0.2, 0.98), curved(paint));
    mesh.position.set(lane * LANE, 3.45, 0.17);
    this.group.add(mesh);
    return { context: canvas.getContext("2d"), map, shown: "" };
  }

  private write(index: number, word: string, look: Look): void {
    const board = this.boards[index];
    const shown = `${look}:${word}`;
    if (!board?.context || board.shown === shown) return;
    board.shown = shown;
    const { context, map } = board;
    const [paper, ink] = LOOK[look];
    context.clearRect(0, 0, WIDTH, HEIGHT);
    map.needsUpdate = true;
    // Taken away by a hint: the lane stands empty.
    if (!word) return;
    const plate = (inset: number, radius: number, color: string): void => {
      context.fillStyle = color;
      context.beginPath();
      context.roundRect(inset, inset, WIDTH - inset * 2, HEIGHT - inset * 2, radius);
      context.fill();
    };
    plate(0, 48, DARK);
    plate(12, 38, paper);
    context.fillStyle = ink;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = `700 138px ${this.font}`;
    const width = context.measureText(word).width;
    if (width > WIDTH - 64) context.font = `700 ${(138 * (WIDTH - 64)) / width}px ${this.font}`;
    context.fillText(word, WIDTH / 2, HEIGHT / 2 + 6);
  }
}
