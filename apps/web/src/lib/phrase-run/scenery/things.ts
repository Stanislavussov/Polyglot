import * as THREE from "three";
import { type ThingKind, TRAIN } from "../run";
import { curved, Kit, SHAPE } from "./kit";

function train(c: string, face: string): THREE.Mesh {
  const k = new Kit(),
    z = -TRAIN / 2;
  k.add(SHAPE.box, "#28323f", 0, 0.42, z, 1.6, 0.5, TRAIN - 0.3)
    .add(SHAPE.box, c, 0, 1.75, z, 1.86, 2.2, TRAIN)
    .add(SHAPE.box, "#f6f1e2", 0, 1.42, z, 1.9, 0.22, TRAIN + 0.02)
    .add(SHAPE.box, "#dfe6ea", 0, 2.95, z, 1.6, 0.24, TRAIN - 0.2);
  k.add(SHAPE.box, face, 0, 1.05, 0.04, 1.5, 0.55, 0.1).add(SHAPE.box, "#21384c", 0, 2.2, 0.04, 1.44, 0.8, 0.1);
  for (const s of [-0.55, 0.55]) k.add(SHAPE.orb, "#fff6cf", s, 1.08, 0.1, 0.3, 0.3, 0.12);
  for (let i = 0; i < 4; i++)
    for (const s of [-0.94, 0.94]) k.add(SHAPE.box, "#bfe6f2", s, 2.2, -1.4 - i * 2.05, 0.04, 0.75, 1.3);
  for (let i = 0; i < 4; i++)
    for (const s of [-0.7, 0.7]) k.add(SHAPE.tube, "#1b222b", s, 0.3, -1.2 - i * 2.2, 0.6, 0.2, 0.6, 0, 0, Math.PI / 2);
  return k.mesh();
}

/** Arrows on the rails before a barrier show where to press. */
export const THINGS: Readonly<Record<Exclude<ThingKind, "letter">, () => THREE.Mesh>> = {
  j() {
    const k = new Kit();
    for (let i = 0; i < 3; i++)
      for (const s of [-1, 1]) k.add(SHAPE.box, "#ffcf33", s * 0.24, 0.24, 2.4 + i * 1.15, 0.66, 0.03, 0.24, s * -0.6);
    for (const s of [-0.72, 0.72]) k.add(SHAPE.box, "#26384d", s, 0.42, 0, 0.13, 0.84, 0.5);
    for (let i = 0; i < 6; i++)
      k.add(SHAPE.box, i % 2 ? "#ffffff" : "#e8432e", -0.75 + i * 0.3, 0.66, 0, 0.302, 0.36, 0.14);
    k.add(SHAPE.ball, "#ffcf33", -0.72, 0.95, 0, 0.24, 0.24, 0.24).add(
      SHAPE.ball,
      "#ffcf33",
      0.72,
      0.95,
      0,
      0.24,
      0.24,
      0.24,
    );
    return k.mesh();
  },
  s() {
    const k = new Kit();
    for (let i = 0; i < 3; i++)
      for (const s of [-1, 1]) k.add(SHAPE.box, "#35c8f0", s * 0.24, 0.24, 1.9 + i * 1.15, 0.66, 0.03, 0.24, s * 0.6);
    for (const s of [-0.92, 0.92]) k.add(SHAPE.box, "#26384d", s, 1.45, 0, 0.14, 2.9, 0.2);
    for (let i = 0; i < 6; i++)
      k.add(SHAPE.box, i % 2 ? "#26384d" : "#ffcf33", -0.83 + i * 0.332, 1.85, 0, 0.334, 1.3, 0.22);
    k.add(SHAPE.box, "#ffffff", 0, 1.12, 0.02, 2, 0.1, 0.26);
    return k.mesh();
  },
  T: () => train("#2f7fbd", "#ffcf33"),
  M: () => train("#d8432f", "#ffffff"),
  coin() {
    const k = new Kit();
    k.add(SHAPE.disc, "#d08a00", 0, 0, 0, 0.62, 0.11, 0.62, 0, Math.PI / 2)
      .add(SHAPE.disc, "#ffd63d", 0, 0, 0, 0.52, 0.13, 0.52, 0, Math.PI / 2)
      .add(SHAPE.box, "#fff0a6", 0, 0, 0, 0.1, 0.3, 0.15);
    return k.mesh();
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
