import type { Scene } from "./countries";
import { at, between, type Draw, Kit, LEN, pickOf, type Random, ring, SHAPE } from "./kit";
import { tree } from "./plants";

export interface Nature extends Scene {
  /** One side of the way, `s` being -1 on the left and 1 on the right. */
  side(k: Kit, r: Random, s: number): void;
  /** What stands on the horizon. */
  back(q: Kit): void;
}

const peak = (a: Draw, x: number, z: number, w: number, h: number, c: string, snow: string): void => {
  const t = x + z;
  a(SHAPE.pyramid, c, x, h / 2, z, w, h, w, t);
  a(SHAPE.pyramid, snow, x, h * 0.83, z, w * 0.35, h * 0.35, w * 0.35, t);
};
const range = (q: Kit, colors: readonly string[], snow: string, h: number): void => {
  const a = at(q, 0, -20);
  const n = 11;
  for (let i = 0; i < n; i += 1)
    peak(
      a,
      (i - (n - 1) / 2) * 15,
      (i % 3) * -6,
      26,
      h + ((i * 7) % 5) * h * 0.16,
      colors[i % colors.length] as string,
      snow,
    );
};

/** What lies between the cities. */
export const NATURE: readonly Nature[] = [
  {
    id: "taiga",
    top: "#62aed6",
    low: "#e3efe0",
    ground: "#5d9155",
    walk: "#7c9a5b",
    side(k: Kit, r: Random, s: number) {
      for (let i = 0; i < 15; i++) tree(k, r, s * between(r, 5.8, 24), between(r, 0, LEN), between(r, 0.9, 2), "pine");
      for (let i = 0; i < 4; i++)
        k.add(SHAPE.rock, "#8a9196", s * between(r, 5.4, 12), 0.3, -between(r, 0, LEN), 1.4, 1, 1.2, r() * 3);
      for (let i = 0; i < 5; i++) {
        const x = s * between(r, 5, 8),
          z = -between(r, 0, LEN);
        k.add(SHAPE.tube, "#fff3df", x, 0.2, z, 0.14, 0.4, 0.14).add(SHAPE.ball, "#d8432f", x, 0.44, z, 0.5, 0.3, 0.5);
      }
      if (r() < 0.5) k.add(SHAPE.tube, "#7a4e34", s * 7.4, 0.35, -between(r, 5, 18), 0.7, 4, 0.7, 0, Math.PI / 2, 0.5);
    },
    back(q: Kit) {
      range(q, ["#6d93a0", "#7ba2a8"], "#ffffff", 24);
      const a = at(q, 0, 6);
      for (let i = 0; i < 34; i++)
        a(SHAPE.cone, i % 2 ? "#3e7a58" : "#4a8a60", (i - 17) * 4.4, 6, (i % 3) * 3, 6, 12 + ((i * 5) % 7), 6);
    },
  },
  {
    id: "desert",
    top: "#46a6e8",
    low: "#ffe0a8",
    ground: "#e8bd70",
    walk: "#eccb8b",
    side(k: Kit, r: Random, s: number) {
      for (let i = 0; i < 4; i++)
        k.add(
          SHAPE.orb,
          i % 2 ? "#f0cb84" : "#e2b263",
          s * between(r, 15, 34),
          -0.4,
          -between(r, 0, LEN),
          between(r, 14, 22),
          between(r, 3, 6),
          between(r, 9, 15),
        );
      for (let i = 0; i < 5; i++) {
        const h = between(r, 0.8, 1.5),
          a = at(k, s * between(r, 5.8, 15), -between(r, 1, LEN), h);
        a(SHAPE.bud, "#3f9159", 0, 1.3, 0, 0.62, 1.25, 0.62)(SHAPE.bud, "#3f9159", 0.62, 1.5, 0, 0.36, 0.42, 0.36)(
          SHAPE.tube,
          "#3f9159",
          0.4,
          1.2,
          0,
          0.28,
          0.6,
          0.28,
          0,
          0,
          Math.PI / 2,
        )(SHAPE.bud, "#3f9159", -0.62, 1.9, 0, 0.34, 0.38, 0.34)(
          SHAPE.tube,
          "#3f9159",
          -0.4,
          1.65,
          0,
          0.26,
          0.6,
          0.26,
          0,
          0,
          Math.PI / 2,
        );
        if (r() < 0.5) a(SHAPE.ball, "#ff7fa3", 0, 2.55, 0, 0.4, 0.3, 0.4);
      }
      for (let i = 0; i < 4; i++)
        k.add(SHAPE.rock, "#c47a4d", s * between(r, 5.6, 16), 0.35, -between(r, 0, LEN), 1.6, 1.2, 1.3, r() * 3);
    },
    back(q: Kit) {
      const a = at(q, 0, -10);
      for (const [x, w, h] of [
        [-42, 26, 20],
        [-16, 13, 26],
        [12, 9, 17],
        [34, 24, 23],
        [62, 20, 16],
      ])
        a(SHAPE.tube, "#cf7f50", x, h / 2, 0, w, h, w * 0.7)(
          SHAPE.tube,
          "#e6a06a",
          x,
          h * 0.72,
          0,
          w * 1.03,
          h * 0.12,
          w * 0.73,
        )(SHAPE.tube, "#b9653d", x, 1.5, 0, w * 1.5, 7, w);
    },
  },
  {
    id: "canyon",
    top: "#54b2ea",
    low: "#ffd9b0",
    ground: "#d58a58",
    walk: "#dc9a66",
    side(k: Kit, r: Random, s: number) {
      for (let z = 0; z < LEN; z += 6) {
        const w = between(r, 5, 8),
          h = between(r, 7, 12);
        k.add(SHAPE.box, "#c56a42", s * (7.2 + w / 2), h * 0.3, -(z + 3), w, h * 0.6, 6.1)
          .add(SHAPE.box, "#e09a66", s * (7.5 + w / 2), h * 0.62, -(z + 3), w, h * 0.1, 6.1)
          .add(SHAPE.box, "#b85a38", s * (7.9 + w / 2), h * 0.8, -(z + 3), w, h * 0.3, 6.1)
          .add(SHAPE.box, "#d98556", s * (8.2 + w / 2), h, -(z + 3), w, h * 0.12, 6.1);
      }
      for (let i = 0; i < 5; i++)
        k.add(SHAPE.rock, "#b85a38", s * between(r, 5, 6.8), 0.3, -between(r, 0, LEN), 1.2, 1, 1.1, r() * 3);
      for (let i = 0; i < 3; i++)
        k.add(SHAPE.ball, "#7f9a4a", s * between(r, 5, 6.6), 0.3, -between(r, 0, LEN), 0.9, 0.8, 0.9);
    },
    back(q: Kit) {
      const a = at(q, 0, 0);
      for (const x of [-12, 12]) a(SHAPE.box, "#c56a42", x, 11, 0, 7, 22, 8);
      a(SHAPE.box, "#d98556", 0, 21, 0, 31, 5, 8);
      for (const [x, h] of [
        [-34, 30],
        [36, 26],
        [-56, 20],
        [58, 34],
      ])
        a(SHAPE.box, "#cf7a4e", x, h / 2, -14, 19, h, 10)(SHAPE.box, "#e6a672", x, h * 0.7, -14, 19.4, h * 0.1, 10.4);
    },
  },
  {
    id: "mountains",
    top: "#4a9be0",
    low: "#e6f2f6",
    ground: "#83b063",
    walk: "#9db873",
    side(k: Kit, r: Random, s: number) {
      const a = at(k, 0, 0);
      for (let i = 0; i < 3; i++)
        peak(
          a,
          s * between(r, 22, 34),
          -(4 + i * 8),
          between(r, 13, 18),
          between(r, 11, 19),
          i % 2 ? "#7d8c99" : "#8b99a4",
          "#ffffff",
        );
      for (let i = 0; i < 6; i++) tree(k, r, s * between(r, 6, 14), between(r, 0, LEN), between(r, 0.8, 1.5), "pine");
      for (let i = 0; i < 4; i++)
        k.add(SHAPE.rock, "#9aa4ab", s * between(r, 5.4, 12), 0.4, -between(r, 0, LEN), 1.7, 1.3, 1.4, r() * 3);
      for (let i = 0; i < 9; i++)
        k.add(
          SHAPE.ball,
          pickOf(r, ["#ffffff", "#ffd84f", "#b58bea"]),
          s * between(r, 4.9, 9),
          0.16,
          -between(r, 0, LEN),
          0.26,
          0.26,
          0.26,
        );
      if (r() < 0.5) k.add(SHAPE.disc, "#4fb3dc", s * 13, 0.04, -12, 8, 0.08, 10);
    },
    back(q: Kit) {
      range(q, ["#76899a", "#889aa9", "#6b7f92"], "#ffffff", 34);
    },
  },
  {
    id: "coast",
    top: "#2fa3ea",
    low: "#fdf2d2",
    ground: "#37a3d3",
    walk: "#f3dfa8",
    side(k: Kit, r: Random, s: number) {
      k.add(SHAPE.box, "#fbeec6", s * 11.4, -0.02, -LEN / 2, 3, 0.12, LEN).add(
        SHAPE.box,
        "#8fdcec",
        s * 13.6,
        -0.03,
        -LEN / 2,
        2,
        0.12,
        LEN,
      );
      for (let i = 0; i < 8; i++)
        k.add(SHAPE.box, "#d5f3f8", s * between(r, 16, 38), 0.02, -between(r, 0, LEN), between(r, 2, 5), 0.05, 0.2);
      for (let i = 0; i < 4; i++) tree(k, r, s * between(r, 6.6, 10.6), i * 6 + 2, between(r, 0.9, 1.4), "palm");
      if (r() < 0.7) {
        const x = s * between(r, 18, 28),
          z = -between(r, 4, 20);
        k.add(SHAPE.box, "#ffffff", x, 0.5, z, 1.8, 0.8, 4)
          .add(SHAPE.tube, "#7a4e34", x, 2.8, z, 0.12, 4.4, 0.12)
          .add(SHAPE.roof, pickOf(r, ["#ff6f5c", "#ffcf33", "#ffffff"]), x, 1.4, z + 0.9, 1.6, 3.6, 0.06, Math.PI / 2);
      }
      const c = pickOf(r, ["#e8432e", "#1f8fbf", "#f2a51f"]),
        z = -between(r, 6, 18);
      k.add(SHAPE.tube, "#ffffff", s * 9.4, 1.1, z, 0.1, 2.2, 0.1).add(SHAPE.cone, c, s * 9.4, 2.3, z, 2.8, 0.8, 2.8);
    },
    back(q: Kit) {
      const a = at(q, 0, 0);
      a(SHAPE.orb, "#6fae5e", 0, 0, 0, 30, 12, 16)(SHAPE.tube, "#ffffff", 0, 13, 0, 4, 16, 4)(
        SHAPE.tube,
        "#d8432f",
        0,
        10,
        0,
        4.1,
        3,
        4.1,
      )(SHAPE.tube, "#d8432f", 0, 16, 0, 4.1, 3, 4.1)(SHAPE.tube, "#ffe28a", 0, 22, 0, 3, 2.4, 3)(
        SHAPE.cone,
        "#d8432f",
        0,
        24.4,
        0,
        4.4,
        2.6,
        4.4,
      );
      for (const x of [-46, 44]) a(SHAPE.orb, "#7dbb72", x, 0, -8, 34, 18, 16);
    },
  },
  {
    id: "autumn",
    top: "#6cb0de",
    low: "#ffe9c6",
    ground: "#c9a24d",
    walk: "#d6b365",
    side(k: Kit, r: Random, s: number) {
      for (let i = 0; i < 9; i++) tree(k, r, s * between(r, 6, 20), between(r, 0, LEN), between(r, 0.9, 1.6), "autumn");
      for (let i = 0; i < 16; i++)
        k.add(
          SHAPE.disc,
          pickOf(r, ["#e8642c", "#f3b52f", "#c8402f"]),
          s * between(r, 4.6, 10),
          0.06,
          -between(r, 0, LEN),
          0.34,
          0.03,
          0.34,
        );
      if (r() < 0.6)
        for (const z of [7, 11]) k.add(SHAPE.tube, "#e9c25c", s * 13, 0.9, -z, 1.8, 2.2, 1.8, 0, 0, Math.PI / 2);
    },
    back(q: Kit) {
      const a = at(q, 0, 0);
      for (let i = 0; i < 8; i++)
        a(
          SHAPE.orb,
          ["#d98a3c", "#c96a35", "#e0a545"][i % 3],
          (i - 3.5) * 18,
          0,
          (i % 2) * -8,
          30,
          18 + ((i * 5) % 4) * 4,
          16,
        );
    },
  },
  {
    id: "snow",
    top: "#2c4a94",
    low: "#c3dcf0",
    ground: "#eaf2f8",
    walk: "#f4f8fb",
    side(k: Kit, r: Random, s: number) {
      for (let i = 0; i < 9; i++)
        tree(k, r, s * between(r, 6, 20), between(r, 0, LEN), between(r, 0.9, 1.8), "snowpine");
      for (let i = 0; i < 4; i++)
        k.add(
          SHAPE.orb,
          "#ffffff",
          s * between(r, 6, 16),
          0,
          -between(r, 0, LEN),
          between(r, 2, 5),
          1.2,
          between(r, 2, 4),
        );
      for (let i = 0; i < 3; i++)
        k.add(
          SHAPE.pyramid,
          "#8fd3ee",
          s * between(r, 5.4, 8),
          0.7,
          -between(r, 0, LEN),
          0.7,
          between(r, 1, 2),
          0.7,
          r() * 3,
        );
      if (r() < 0.5) {
        const a = at(k, s * 6.4, -between(r, 5, 18));
        a(SHAPE.orb, "#ffffff", 0, 0.6, 0, 1.5, 1.4, 1.5)(SHAPE.orb, "#ffffff", 0, 1.6, 0, 1.1, 1, 1.1)(
          SHAPE.orb,
          "#ffffff",
          0,
          2.35,
          0,
          0.8,
          0.75,
          0.8,
        )(
          SHAPE.cone,
          "#f08a2c",
          0,
          2.35,
          0.5,
          0.16,
          0.5,
          0.16,
          0,
          Math.PI / 2,
        )(SHAPE.ball, "#26384d", -0.15, 2.5, 0.36, 0.1, 0.1, 0.1)(
          SHAPE.ball,
          "#26384d",
          0.15,
          2.5,
          0.36,
          0.1,
          0.1,
          0.1,
        );
      }
    },
    back(q: Kit) {
      range(q, ["#8fa9cc", "#a3bbd9"], "#ffffff", 26);
      const a = at(q, 0, -34);
      for (const [y, h, c] of [
        [40, 5, "#8ff2c8"],
        [45, 4, "#74dcd6"],
        [49, 3, "#8f9ff0"],
      ] as const)
        for (let i = 0; i < 160; i++)
          a(SHAPE.box, c, (i - 80) * 0.9, y + Math.sin(i * 0.09) * 4, 0, 1, h + Math.sin(i * 0.05) * 1.5, 0.1);
    },
  },
  {
    id: "jungle",
    top: "#45b3d8",
    low: "#eaf6cf",
    ground: "#4f9f49",
    walk: "#79a94f",
    side(k: Kit, r: Random, s: number) {
      for (let i = 0; i < 6; i++)
        tree(k, r, s * between(r, 8, 19), between(r, 0, LEN), between(r, 1.1, 1.8), i % 3 ? "palm" : "oak");
      for (let i = 0; i < 7; i++) {
        const a = at(k, s * between(r, 5, 11), -between(r, 0, LEN), between(r, 0.8, 1.4));
        ring(6, (t) =>
          a(
            SHAPE.box,
            i % 2 ? "#3fae58" : "#2f8f4c",
            Math.cos(t) * 0.5,
            0.5,
            Math.sin(t) * 0.5,
            1.2,
            0.06,
            0.34,
            -t,
            0,
            0.55,
          ),
        );
      }
      for (let i = 0; i < 6; i++)
        k.add(
          SHAPE.ball,
          pickOf(r, ["#ff5f8a", "#ffb52f", "#ffffff"]),
          s * between(r, 4.9, 9),
          0.5,
          -between(r, 0, LEN),
          0.36,
          0.36,
          0.36,
        );
      if (r() < 0.45) {
        const x = s * 16;
        k.add(SHAPE.rock, "#7f8a80", x, 4, -12, 8, 12, 10)
          .add(SHAPE.box, "#bfeaf6", x - s * 3.4, 3.6, -12, 0.6, 7.4, 2.4)
          .add(SHAPE.disc, "#5cc4dd", x - s * 5, 0.05, -12, 5, 0.1, 6);
      }
    },
    back(q: Kit) {
      const a = at(q, 0, -6);
      a(SHAPE.cone, "#6f7f63", 0, 15, 0, 56, 30, 40)(SHAPE.cone, "#55604f", 0, 26, 0, 16, 9, 12)(
        SHAPE.ball,
        "#ff7a3c",
        0,
        30,
        0,
        5,
        2.4,
        4,
      )(SHAPE.orb, "#e9e4e0", 3, 36, 0, 9, 6, 6)(SHAPE.orb, "#f4f0ec", 9, 41, 0, 12, 7, 7);
      for (let i = 0; i < 12; i++) a(SHAPE.orb, i % 2 ? "#4b9a55" : "#3f8a4c", (i - 5.5) * 11, 0, 14, 17, 11, 10);
    },
  },
];
