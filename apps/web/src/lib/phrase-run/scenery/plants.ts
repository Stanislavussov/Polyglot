import { at, type Kit, pickOf, type Random, ring, SHAPE } from "./kit";

export type TreeKind = "oak" | "birch" | "orange" | "palm" | "cypress" | "pine" | "snowpine" | "autumn";

export function tree(k: Kit, r: Random, x: number, z: number, h: number, kind: TreeKind): void {
  const a = at(k, x, -z, h);
  if (kind === "palm") {
    a(SHAPE.tube, "#a5764c", 0, 2.2, 0, 0.3, 4.4, 0.3);
    ring(7, (t) => a(SHAPE.box, "#3f9b52", Math.cos(t) * 0.95, 4.35, Math.sin(t) * 0.95, 2, 0.1, 0.5, -t, 0, -0.35));
    return;
  }
  if (kind === "cypress") {
    a(SHAPE.tube, "#7a4e34", 0, 0.4, 0, 0.24, 0.8, 0.24)(SHAPE.orb, "#2f6e46", 0, 3, 0, 1.2, 5.2, 1.2);
    return;
  }
  if (kind === "pine" || kind === "snowpine") {
    const w = kind === "snowpine";
    a(SHAPE.tube, "#7a4e34", 0, 0.6, 0, 0.28, 1.2, 0.28);
    for (let i = 0; i < 3; i++) {
      a(SHAPE.cone, w ? "#4f8c80" : "#2f8a5b", 0, 1.8 + i * 0.95, 0, 2.4 - i * 0.6, 1.7, 2.4 - i * 0.6);
      if (w) a(SHAPE.cone, "#ffffff", 0, 2.2 + i * 0.95, 0, 1.6 - i * 0.4, 1.1, 1.6 - i * 0.4);
    }
    return;
  }
  a(SHAPE.tube, kind === "birch" ? "#f4f1ea" : "#7a4e34", 0, 1, 0, 0.26, 2, 0.26);
  if (kind === "birch")
    a(SHAPE.box, "#39363e", 0, 0.8, 0.13, 0.2, 0.1, 0.04)(SHAPE.box, "#39363e", 0.05, 1.4, 0.13, 0.16, 0.08, 0.04);
  const g = pickOf(
    r,
    kind === "birch"
      ? ["#a3cf5a", "#8cc152"]
      : kind === "autumn"
        ? ["#e8642c", "#f3b52f", "#d1482f", "#e89a2c"]
        : ["#3f9b52", "#57b04f"],
  );
  a(SHAPE.ball, g, 0, 2.7, 0, 2.2, 2.1, 2.2, r() * 3)(SHAPE.ball, g, 0.55, 3.5, 0.2, 1.5, 1.4, 1.5, r() * 3);
  if (kind === "orange")
    for (let i = 0; i < 6; i++) {
      const t = r() * 6.3;
      a(SHAPE.ball, "#ff8f1f", Math.cos(t) * 1.05, 2.3 + r() * 1.1, Math.sin(t) * 1.05, 0.32, 0.32, 0.32);
    }
}
