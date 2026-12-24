import type * as THREE from "three";
import { type ThingKind, TRAIN } from "../run";
import { Kit, SHAPE } from "./kit";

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
export const THINGS: Readonly<Record<ThingKind, () => THREE.Mesh>> = {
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
};
