import * as THREE from "three";
import { ROOF, STACK, type ThingKind } from "../../../lib/phrase-run/run";
import { curved, Kit, SHAPE } from "./kit";

const GOLD = "#ffcf33";
const PAPER = "#f6f1e2";

/** A thick book lying down, its spine to the runner. */
function book(k: Kit, cover: string, y: number, height: number, width: number, shift: number): void {
  const z = -STACK / 2;
  const board = 0.12;
  for (const side of [y + board / 2, y + height - board / 2])
    k.add(SHAPE.box, cover, shift, side, z, width, board, STACK);
  k.add(SHAPE.box, PAPER, shift, y + height / 2, z - 0.1, width - 0.14, height - board * 2, STACK - 0.4);
  // The edges of the pages.
  for (const line of [0.36, 0.64])
    k.add(SHAPE.box, "#dccfb2", shift, y + height * line, z - 0.1, width - 0.12, 0.03, STACK - 0.4);
  k.add(SHAPE.box, cover, shift, y + height / 2, -0.1, width, height, 0.24);
  for (const side of [-0.34, 0.34])
    k.add(SHAPE.box, GOLD, shift + side * width, y + height / 2, 0.03, 0.08, height, 0.03);
  k.add(SHAPE.box, PAPER, shift, y + height / 2, 0.03, width * 0.42, height * 0.4, 0.03);
}

/** Books as high as the runner's jump, `y` above the ground. */
function books(covers: readonly [string, string, string], from: number): Kit {
  const k = new Kit();
  const height = (ROOF - from) / 3;
  covers.forEach((cover, i) => {
    book(k, cover, from + i * height, height - 0.02, i === 1 ? 1.76 : 1.88, i === 1 ? 0.05 : 0);
  });
  return k;
}

const arrows = (k: Kit, color: string, from: number, turn: number): Kit => {
  for (let i = 0; i < 3; i++)
    for (const s of [-1, 1]) k.add(SHAPE.box, color, s * 0.24, 0.24, from + i * 1.15, 0.66, 0.03, 0.24, s * turn);
  return k;
};

/** Arrows on the way before a barrier show where to press. */
export const THINGS: Readonly<Record<Exclude<ThingKind, "letter">, () => THREE.Mesh>> = {
  /** A pencil across the lane, to jump over. */
  j() {
    const k = arrows(new Kit(), GOLD, 2.4, -0.6);
    const across = Math.PI / 2;
    for (const s of [-0.6, 0.6]) k.add(SHAPE.box, "#26384d", s, 0.26, 0, 0.16, 0.52, 0.5);
    return k
      .add(SHAPE.tube, "#ffb81f", -0.06, 0.7, 0, 0.42, 1.24, 0.42, 0, 0, across)
      .add(SHAPE.tube, "#dfe6ea", 0.63, 0.7, 0, 0.44, 0.16, 0.44, 0, 0, across)
      .add(SHAPE.tube, "#e8432e", 0.8, 0.7, 0, 0.42, 0.2, 0.42, 0, 0, across)
      .add(SHAPE.cone, "#f3d3a2", -0.84, 0.7, 0, 0.42, 0.34, 0.42, 0, 0, across)
      .add(SHAPE.cone, "#26384d", -0.95, 0.7, 0, 0.16, 0.14, 0.16, 0, 0, across)
      .mesh();
  },
  /** A ruler held high, to slide under. */
  s() {
    const k = arrows(new Kit(), "#35c8f0", 1.9, 0.6);
    for (const s of [-0.92, 0.92]) k.add(SHAPE.box, "#26384d", s, 1.45, 0, 0.14, 2.9, 0.2);
    k.add(SHAPE.box, "#2fa7a0", 0, 1.82, 0, 1.98, 1.4, 0.22).add(SHAPE.box, "#ffffff", 0, 1.16, 0.02, 2, 0.08, 0.26);
    for (let i = 0; i < 13; i++) {
      const long = i % 4 === 0;
      k.add(SHAPE.box, "#ffffff", -0.84 + i * 0.14, long ? 1.46 : 1.36, 0.12, 0.045, long ? 0.52 : 0.3, 0.03);
    }
    return k.mesh();
  },
  T: () => books(["#2f5fa8", "#1f7d6b", "#7a3f9d"], 0).mesh(),
  /** The same books on a cart: this one comes closer. */
  M() {
    const k = books(["#b5322a", "#d9822b", "#8f2442"], 0.5);
    k.add(SHAPE.box, "#26384d", 0, 0.42, -STACK / 2, 1.7, 0.16, STACK - 0.2);
    for (let i = 0; i < 4; i++)
      for (const s of [-0.72, 0.72])
        k.add(SHAPE.tube, "#1b222b", s, 0.28, -0.7 - i * 2.5, 0.52, 0.18, 0.52, 0, 0, Math.PI / 2);
    return k.mesh();
  },
  /** The monster's head, struck in gold. */
  coin() {
    const k = new Kit();
    k.add(SHAPE.disc, "#d08a00", 0, 0, 0, 0.62, 0.11, 0.62, 0, Math.PI / 2).add(
      SHAPE.disc,
      "#ffd63d",
      0,
      0,
      0,
      0.52,
      0.13,
      0.52,
      0,
      Math.PI / 2,
    );
    for (const s of [-1, 1]) {
      k.add(SHAPE.pyramid, "#d08a00", s * 0.2, 0.31, 0, 0.2, 0.24, 0.1, 0, 0, s * -0.4);
      k.add(SHAPE.box, "#7a4a00", s * 0.11, 0.04, 0, 0.08, 0.13, 0.15);
    }
    return k.add(SHAPE.box, "#7a4a00", 0, -0.12, 0, 0.18, 0.04, 0.15).mesh();
  },
  rocket() {
    const k = new Kit()
      .add(SHAPE.tube, "#ffffff", 0, 0, 0, 0.46, 0.8, 0.46)
      .add(SHAPE.tube, "#26384d", 0, -0.45, 0, 0.36, 0.14, 0.36)
      .add(SHAPE.cone, "#e8432e", 0, 0.62, 0, 0.48, 0.48, 0.48)
      .add(SHAPE.orb, "#3fb2e6", 0, 0.12, 0.2, 0.24, 0.24, 0.14)
      .add(SHAPE.cone, "#ffcf33", 0, -0.7, 0, 0.3, 0.42, 0.3, 0, Math.PI);
    for (const s of [-1, 1]) k.add(SHAPE.box, "#e8432e", s * 0.28, -0.3, 0, 0.12, 0.42, 0.3, 0, 0, s * 0.45);
    return k.mesh();
  },
  magnet() {
    const k = new Kit();
    for (const s of [-1, 1])
      k.add(SHAPE.box, "#d8432f", s * 0.32, 0.08, 0, 0.26, 0.5, 0.26).add(
        SHAPE.box,
        "#f4f7f9",
        s * 0.32,
        0.44,
        0,
        0.27,
        0.24,
        0.27,
      );
    // The bend at the bottom, in short straight pieces.
    for (let i = 0; i <= 6; i++) {
      const a = Math.PI + (i / 6) * Math.PI;
      k.add(SHAPE.box, "#d8432f", Math.cos(a) * 0.32, -0.15 + Math.sin(a) * 0.32, 0, 0.26, 0.24, 0.26, 0, 0, a);
    }
    return k.mesh();
  },
  shield: () =>
    new Kit()
      .add(SHAPE.box, "#ffffff", 0, 0.18, 0, 0.92, 0.6, 0.16)
      .add(SHAPE.pyramid, "#ffffff", 0, -0.38, 0, 0.92, 0.56, 0.16, 0, Math.PI)
      .add(SHAPE.box, "#2f7fbd", 0, 0.18, 0, 0.72, 0.46, 0.24)
      .add(SHAPE.pyramid, "#2f7fbd", 0, -0.25, 0, 0.72, 0.4, 0.24, 0, Math.PI)
      .mesh(),
  heart() {
    const k = new Kit().add(SHAPE.box, "#e8432e", 0, -0.04, 0, 0.5, 0.5, 0.26, 0, 0, Math.PI / 4);
    for (const s of [-1, 1]) k.add(SHAPE.disc, "#e8432e", s * 0.177, 0.137, 0, 0.5, 0.26, 0.5, 0, Math.PI / 2);
    return k.add(SHAPE.orb, "#ffd9d2", -0.2, 0.22, 0.13, 0.14, 0.14, 0.08).mesh();
  },
};

const TILE = 128;
/** A letter of the hunted word, on a plate like those of the gates. */
export function letterTile(letter: string, font: string): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = TILE;
  canvas.height = TILE;
  const context = canvas.getContext("2d");
  if (context) {
    for (const [inset, color] of [
      [0, "#10243a"],
      [7, "#ffcf33"],
    ] as const) {
      context.fillStyle = color;
      context.beginPath();
      context.roundRect(inset, inset, TILE - inset * 2, TILE - inset * 2, 26 - inset);
      context.fill();
    }
    context.fillStyle = "#10243a";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = `700 92px ${font}`;
    context.fillText(letter, TILE / 2, TILE / 2 + 2);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const paint = new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), curved(paint));
  mesh.frustumCulled = false;
  return mesh;
}
