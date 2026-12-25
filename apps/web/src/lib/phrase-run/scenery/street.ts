import type { Country, Scene } from "./countries";
import { type Kit, LANE, LEN, pickOf, type Random, SHAPE } from "./kit";

const STONES = ["#c9b9a3", "#bfae97", "#d3c5b0", "#c4b39d"];

/** Three paved lanes, a light kerb between them. */
export function paving(k: Kit, c: Scene): void {
  k.add(SHAPE.box, "#9c8b78", 0, -0.06, -LEN / 2, 7.6, 0.12, LEN);
  for (const s of [-1, 1])
    k.add(SHAPE.box, "#efe2c4", s * 4.05, 0.04, -LEN / 2, 0.5, 0.32, LEN)
      .add(SHAPE.box, c.walk, s * 7.3, -0.02, -LEN / 2, 6.2, 0.14, LEN)
      .add(SHAPE.box, c.ground, s * 38, -0.07, -LEN / 2, 56, 0.12, LEN);
  // A joint of the stones moves from side to side, as in laid paving.
  const row = 1.2;
  for (let i = 0; i < LEN / row; i++)
    for (const l of [-1, 0, 1]) {
      const left = (i + l + 1) % 2 ? 0.66 : 1.06;
      const paint = (n: number) => STONES[(i * 3 + l + 1 + n) % STONES.length] as string;
      const z = -(i + 0.5) * row;
      k.add(SHAPE.box, paint(0), l * LANE - 0.88 + left / 2, 0.03, z, left, 0.1, row - 0.07);
      k.add(SHAPE.box, paint(2), l * LANE + 0.91 - (1.72 - left) / 2, 0.03, z, 1.72 - left, 0.1, row - 0.07);
    }
  for (const s of [-0.5, 0.5]) k.add(SHAPE.box, "#f3ead6", s * LANE, 0.08, -LEN / 2, 0.14, 0.1, LEN);
}

export function lamp(k: Kit, side: number, z: number): void {
  k.add(SHAPE.tube, "#26384d", side * 5, 1.6, -z, 0.12, 3.2, 0.12).add(
    SHAPE.ball,
    "#fff0a8",
    side * 5,
    3.3,
    -z,
    0.36,
    0.36,
    0.36,
  );
}
export function houses(k: Kit, r: Random, side: number, c: Country): void {
  let z = 0;
  while (z < LEN - 1) {
    const w = Math.min(4 + r() * 2.6, LEN - z),
      h = c.height[0] + r() * (c.height[1] - c.height[0]),
      x = side * 7.8,
      f = side * 5.28,
      m = -(z + w / 2),
      wall = pickOf(r, c.wall),
      tile = pickOf(r, c.tile);
    k.add(SHAPE.box, wall, x, h / 2, m, 5, h, w - 0.08);
    if (c.roof === "gable") k.add(SHAPE.roof, tile, x, h, m, 5.5, 1.9, w);
    if (c.roof === "front")
      k.add(SHAPE.roof, wall, x, h, m, w - 0.08, 2.3, 4.9, Math.PI / 2)
        .add(
          SHAPE.box,
          tile,
          x,
          h + 1.3,
          m - w / 4 - 0.05,
          5.5,
          0.22,
          Math.hypot(w / 2, 2.5),
          0,
          Math.atan2(2.5, w / 2) * -1,
        )
        .add(
          SHAPE.box,
          tile,
          x,
          h + 1.3,
          m + w / 4 + 0.05,
          5.5,
          0.22,
          Math.hypot(w / 2, 2.5),
          0,
          Math.atan2(2.5, w / 2),
        );
    if (c.roof === "step") {
      for (let i = 0; i < 3; i++)
        k.add(SHAPE.box, wall, f + side * 0.3, h + 0.4 + i * 0.75, m, 0.6, 0.8, (w - 0.1) * (1 - i * 0.3)).add(
          SHAPE.box,
          c.trim,
          f + side * 0.3,
          h + 0.84 + i * 0.75,
          m,
          0.72,
          0.12,
          (w - 0.1) * (1 - i * 0.3) + 0.1,
        );
      k.add(SHAPE.roof, tile, x + side * 0.4, h, m, w, 2, 4.4, Math.PI / 2);
    }
    if (c.roof === "mansard") {
      k.add(SHAPE.box, c.trim, x, h, m, 5.3, 0.24, w)
        .add(SHAPE.box, tile, x + side * 0.25, h + 0.95, m, 4.6, 1.8, w - 0.1)
        .add(SHAPE.box, tile, x + side * 0.5, h + 1.95, m, 3.8, 0.3, w - 0.4);
      for (let q = 1; q < w - 0.6; q += 1.6)
        k.add(SHAPE.box, c.trim, f + side * 0.3, h + 0.95, -(z + q), 0.5, 1.1, 0.8).add(
          SHAPE.box,
          "#33566f",
          f + side * 0.04,
          h + 0.95,
          -(z + q),
          0.1,
          0.8,
          0.5,
        );
    }
    if (c.roof === "flat") k.add(SHAPE.box, tile, x, h + 0.12, m, 5.2, 0.26, w + 0.02);
    if (c.chimney)
      k.add(SHAPE.box, wall, x - side * 0.6, h + 1.8, m + w * 0.3, 0.9, 1.6, 0.7).add(
        SHAPE.tube,
        "#d08a5a",
        x - side * 0.6,
        h + 2.8,
        m + w * 0.3,
        0.3,
        0.5,
        0.3,
      );
    if (c.timber) {
      for (let y = 2.3; y < h; y += 1.75) k.add(SHAPE.box, c.trim, f, y, m, 0.1, 0.16, w);
      for (let q = 0.1; q <= w; q += (w - 0.2) / 3) k.add(SHAPE.box, c.trim, f, h / 2, -(z + q), 0.1, h, 0.16);
      for (const s of [-1, 1]) k.add(SHAPE.box, c.trim, f, 3.2, m + s * (w / 2 - 0.65), 0.1, 1.9, 0.14, 0, s * 0.6);
    }
    if (c.azulejo && (wall === "#dcebf5" || wall === "#ffffff"))
      for (let y = 0.6; y < h; y += 0.8)
        for (let q = 0.5; q < w - 0.2; q += 0.8)
          k.add(
            SHAPE.box,
            ((q * 10 + y * 10) | 0) % 3 ? "#5b97cc" : "#9cc4e4",
            f + side * 0.02,
            y,
            -(z + q),
            0.1,
            0.34,
            0.34,
            0,
            0.785,
          );
    for (let y = 2.9; y + 1 < h; y += 1.75)
      for (let q = 1; q < w - 0.6; q += 1.55) {
        k.add(SHAPE.box, c.trim, f, y + 0.5, -(z + q), 0.12, 1.2, 0.94).add(
          SHAPE.box,
          r() < 0.25 ? "#ffe28a" : "#33566f",
          f - side * 0.04,
          y + 0.5,
          -(z + q),
          0.12,
          1,
          0.72,
        );
        if (c.balcony && r() < 0.5)
          k.add(SHAPE.box, "#3b3f48", f - side * 0.3, y - 0.02, -(z + q), 0.6, 0.1, 1.2).add(
            SHAPE.box,
            "#3b3f48",
            f - side * 0.58,
            y + 0.25,
            -(z + q),
            0.05,
            0.5,
            1.2,
          );
      }
    k.add(SHAPE.box, "#4a3440", f, 1.05, m, 0.12, 2.1, 1);
    if (c.awning && r() < 0.7) {
      const a = pickOf(r, c.awning);
      for (let i = 0; i < 6; i++)
        k.add(
          SHAPE.box,
          i % 2 ? "#ffffff" : a,
          f - side * 0.55,
          2.35,
          m + (i - 2.5) * 0.42,
          1.2,
          0.1,
          0.42,
          0,
          0,
          side * 0.32,
        );
    }
    z += w;
  }
}
