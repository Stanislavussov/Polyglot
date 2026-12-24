import { type Draw, ring, SHAPE } from "./kit";

/** What a country is known by, drawn to be told by its outline. */
export const SIGHTS = {
  bigben(a: Draw) {
    const s = "#dcbc7e",
      d = "#b9955a";
    a(SHAPE.box, s, 0, 6, 0, 3, 12, 3);
    for (const x of [-1, 0, 1])
      for (const z of [-1, 1])
        a(SHAPE.box, d, x, 5.4, z * 1.52, 0.3, 10, 0.08)(SHAPE.box, d, z * 1.52, 5.4, x, 0.08, 10, 0.3);
    a(SHAPE.box, s, 0, 13.6, 0, 3.5, 3.4, 3.5).clock(13.6, 1.25, 1.78, "#26384d");
    a(SHAPE.box, d, 0, 15.5, 0, 3.8, 0.4, 3.8)(SHAPE.pyramid, "#4b6472", 0, 17.3, 0, 3.4, 3.4, 3.4)(
      SHAPE.tube,
      "#e8c24a",
      0,
      19.6,
      0,
      0.16,
      1.6,
      0.16,
    );
    a(SHAPE.box, s, 8.2, 2.6, 0.4, 12, 5.2, 3)(SHAPE.box, "#4b6472", 8.2, 5.4, 0.4, 12.2, 0.5, 3.2);
    for (let i = 0; i < 7; i++)
      a(SHAPE.box, d, 2.8 + i * 1.8, 2.8, 1.95, 0.28, 5.8, 0.2)(
        SHAPE.pyramid,
        d,
        2.8 + i * 1.8,
        6.2,
        1.9,
        0.5,
        1.3,
        0.5,
      );
  },
  bus(a: Draw) {
    const c = "#d8291f";
    a(SHAPE.box, c, 0, 2.1, 0, 1.9, 3.4, 5.6);
    for (const y of [1.6, 3]) for (const x of [-0.97, 0.97]) a(SHAPE.box, "#cfeaf5", x, y, 0, 0.05, 0.75, 4.9);
    a(SHAPE.box, "#cfeaf5", 0, 1.7, 2.82, 1.5, 0.9, 0.05)(SHAPE.box, "#cfeaf5", 0, 3, 2.82, 1.5, 0.7, 0.05);
    for (const z of [-1.8, 1.8])
      for (const x of [-0.8, 0.8]) a(SHAPE.tube, "#1b222b", x, 0.4, z, 0.8, 0.3, 0.8, 0, 0, Math.PI / 2);
  },
  phonebox(a: Draw) {
    a(SHAPE.box, "#d8291f", 0, 1.25, 0, 1, 2.5, 1)(SHAPE.box, "#f3e9c8", 0, 2.35, 0, 0.9, 0.22, 1.06)(
      SHAPE.ball,
      "#d8291f",
      0,
      2.5,
      0,
      1,
      0.4,
      1,
    );
    for (const s of [-1, 1])
      a(SHAPE.box, "#d5edf5", s * 0.51, 1.25, 0, 0.04, 1.7, 0.7)(
        SHAPE.box,
        "#d5edf5",
        0,
        1.25,
        s * 0.51,
        0.7,
        1.7,
        0.04,
      );
  },
  eiffel(a: Draw) {
    const c = "#8d6e58",
      d = "#74584a";
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        a.beam(c, [x * 3.6, 0, z * 3.6], [x * 1.9, 5, z * 1.9], 1);
        a.beam(c, [x * 1.9, 5, z * 1.9], [x * 0.85, 10, z * 0.85], 0.7);
        a.beam(c, [x * 0.85, 10, z * 0.85], [x * 0.2, 18, z * 0.2], 0.42);
      }
    a(SHAPE.box, d, 0, 5, 0, 5.2, 0.6, 5.2)(SHAPE.box, d, 0, 10, 0, 2.6, 0.5, 2.6)(
      SHAPE.box,
      d,
      0,
      18,
      0,
      1.1,
      0.7,
      1.1,
    )(SHAPE.tube, c, 0, 19.6, 0, 0.14, 2.6, 0.14);
    for (let y = 11.5; y < 17; y += 1.4) a(SHAPE.box, d, 0, y, 0, 1.5 - (y - 11) * 0.17, 0.2, 1.5 - (y - 11) * 0.17);
  },
  sagrada(a: Draw) {
    const c = "#cfa577",
      d = "#a9805a";
    a(SHAPE.box, c, 0, 3, 0, 8, 6, 5)(SHAPE.roof, d, 0, 6, 0, 8, 2.4, 5);
    [
      [-3, 13],
      [-1.1, 17],
      [1.1, 17],
      [3, 13],
    ].forEach(([x, h], i) => {
      a(SHAPE.tube, c, x, h * 0.35, 2.2, 1.5, h * 0.7, 1.5)(SHAPE.cone, c, x, h * 0.85, 2.2, 1.5, h * 0.34, 1.5)(
        SHAPE.ball,
        ["#e8553c", "#f3c02f", "#3fa583", "#e8553c"][i],
        x,
        h + 0.3,
        2.2,
        0.7,
        1,
        0.7,
      );
      for (let y = 3; y < h * 0.7; y += 1.5) a(SHAPE.box, "#6e4d38", x, y, 2.96, 0.24, 0.9, 0.1);
    });
    a(SHAPE.tube, c, 0, 10, -1, 2.4, 14, 2.4)(SHAPE.cone, c, 0, 20, -1, 2.4, 6.4, 2.4)(
      SHAPE.box,
      "#fff6df",
      0,
      23.6,
      -1,
      0.24,
      1.6,
      0.24,
    )(SHAPE.box, "#fff6df", 0, 23.7, -1, 1, 0.24, 0.24);
    a(SHAPE.box, "#6e4d38", 0, 1.6, 2.6, 1.6, 3.2, 0.3)(
      SHAPE.disc,
      "#5cb7d8",
      0,
      4.7,
      2.55,
      1.8,
      0.1,
      1.8,
      0,
      Math.PI / 2,
    );
  },
  windmill(a: Draw) {
    a(SHAPE.tube, "#fffaf0", 0, 2.4, 0, 3.2, 4.8, 3.2)(SHAPE.cone, "#4d5a68", 0, 5.7, 0, 3.7, 1.9, 3.7)(
      SHAPE.box,
      "#2f6db3",
      0,
      0.9,
      1.58,
      0.9,
      1.8,
      0.1,
    );
    for (let i = 0; i < 4; i++) {
      const t = (i * Math.PI) / 2 + 0.5;
      a(SHAPE.box, "#6f4b34", Math.cos(t) * 1.9, 4.6 + Math.sin(t) * 1.9, 1.95, 3.7, 0.14, 0.12, 0, 0, t)(
        SHAPE.box,
        "#f0e6d2",
        Math.cos(t) * 2.2 - Math.sin(t) * 0.35,
        4.6 + Math.sin(t) * 2.2 + Math.cos(t) * 0.35,
        1.95,
        2.8,
        0.62,
        0.05,
        0,
        0,
        t,
      );
    }
  },
  belem(a: Draw) {
    const c = "#f3ead4",
      d = "#cdbd98";
    a(SHAPE.box, c, 0, 1.5, 2, 8, 3, 7)(SHAPE.box, d, 0, 3.1, 2, 8.4, 0.4, 7.4)(SHAPE.box, c, 0, 6.6, 0, 4.4, 13, 4.4)(
      SHAPE.box,
      d,
      0,
      8.2,
      0,
      5.2,
      0.5,
      5.2,
    )(SHAPE.box, d, 0, 12.6, 0, 5, 0.7, 5)(SHAPE.box, c, 0, 14, 0, 3, 2.4, 3);
    for (const x of [-1, 1]) {
      for (const z of [-1, 1])
        a(SHAPE.tube, c, x * 2.4, 12.9, z * 2.4, 1, 1.8, 1)(SHAPE.onion, d, x * 2.4, 13.8, z * 2.4, 1.1, 1.2, 1.1);
      a(SHAPE.tube, c, x * 4, 3.2, 5.4, 1.2, 2.4, 1.2)(SHAPE.onion, d, x * 4, 4.4, 5.4, 1.3, 1.4, 1.3);
    }
    for (let i = -3; i < 4; i++) a(SHAPE.box, d, i * 1.2, 3.6, 5.6, 0.7, 0.7, 0.3);
    for (const x of [-1, 0, 1])
      a(SHAPE.box, "#6d6450", x * 1.2, 9.6, 2.22, 0.55, 1.5, 0.1)(
        SHAPE.box,
        "#6d6450",
        x * 1.2,
        5.6,
        2.22,
        0.55,
        1.3,
        0.1,
      );
  },
  tram(a: Draw) {
    a(SHAPE.box, "#f6c21c", 0, 1.35, 0, 1.8, 1.5, 4.8)(SHAPE.box, "#fff8e3", 0, 2.5, 0, 1.8, 0.9, 4.8)(
      SHAPE.box,
      "#e8e0cb",
      0,
      3.05,
      0,
      1.95,
      0.2,
      5,
    );
    for (let i = -2; i < 3; i++)
      for (const s of [-1, 1]) a(SHAPE.box, "#53707f", s * 0.92, 2.5, i * 0.92, 0.04, 0.65, 0.7);
    a(SHAPE.box, "#53707f", 0, 2.5, 2.42, 1.3, 0.65, 0.05)(SHAPE.orb, "#fff6cf", 0, 1.4, 2.45, 0.4, 0.4, 0.15)(
      SHAPE.box,
      "#26384d",
      0,
      0.4,
      0,
      1.3,
      0.5,
      3,
    );
  },
  colosseum(a: Draw) {
    const c = "#dcb98a",
      d = "#7c5a40";
    for (const [y, h, n] of [
      [1.7, 3.4, 26],
      [5, 3.2, 26],
      [8.1, 3, 15],
    ])
      ring(26, (t, i) => {
        if (i >= n && y > 8) return;
        const x = Math.cos(t) * 7,
          z = Math.sin(t) * 5.6;
        a(SHAPE.box, c, x, y, z, 1.9, h, 0.9, -t + Math.PI / 2)(
          SHAPE.box,
          d,
          x * 1.04,
          y - 0.1,
          z * 1.04,
          0.8,
          h * 0.62,
          0.8,
          -t + Math.PI / 2,
        );
      });
    ring(26, (t) =>
      a(SHAPE.box, "#c39d6f", Math.cos(t) * 7, 3.4, Math.sin(t) * 5.6, 2, 0.3, 1.3, -t + Math.PI / 2)(
        SHAPE.box,
        "#c39d6f",
        Math.cos(t) * 7,
        6.6,
        Math.sin(t) * 5.6,
        2,
        0.3,
        1.3,
        -t + Math.PI / 2,
      ),
    );
    a(SHAPE.disc, "#c9a679", 0, 0.1, 0, 12, 0.2, 9);
  },
  pisa(a: Draw) {
    const l = 0.075;
    for (let i = 0; i < 8; i++) {
      const y = 1 + i * 1.75,
        x = y * l,
        r = i === 7 ? 2.4 : 3.2;
      a(SHAPE.tube, "#fbf5e6", x, y, 0, r - 0.5, 1.75, r - 0.5, 0, 0, -l)(
        SHAPE.disc,
        "#d9cdb1",
        x + 0.06,
        y + 0.85,
        0,
        r + 0.2,
        0.25,
        r + 0.2,
        0,
        0,
        -l,
      );
      ring(12, (t) => a(SHAPE.box, "#ffffff", x + Math.cos(t) * r * 0.48, y, Math.sin(t) * r * 0.48, 0.2, 1.6, 0.2));
    }
  },
  cologne(a: Draw) {
    const c = "#6d6a70",
      d = "#55525a";
    a(SHAPE.box, c, 0, 4, -4, 5, 8, 10)(SHAPE.roof, d, 0, 8, -4, 5.4, 3.4, 10);
    for (const x of [-2.4, 2.4]) {
      a(SHAPE.box, c, x, 5.5, 2, 2.8, 11, 2.8)(SHAPE.box, c, x, 12, 2, 2, 3, 2)(
        SHAPE.pyramid,
        d,
        x,
        17,
        2,
        2.2,
        8,
        2.2,
      );
      for (const p of [-1, 1])
        for (const q of [-1, 1]) a(SHAPE.pyramid, d, x + p * 1.2, 12.2, 2 + q * 1.2, 0.6, 2.6, 0.6);
      for (const y of [3, 6.4, 9.4]) a(SHAPE.box, "#39363e", x, y, 3.42, 0.8, 1.9, 0.1);
    }
    a(SHAPE.box, c, 0, 4.5, 2, 2.2, 9, 2.2)(SHAPE.pyramid, d, 0, 10.2, 2.4, 2.2, 2.6, 1)(
      SHAPE.disc,
      "#6fa8c8",
      0,
      6.6,
      3.12,
      1.4,
      0.1,
      1.4,
      0,
      Math.PI / 2,
    );
  },
  brandenburg(a: Draw) {
    const c = "#e6d5ad",
      d = "#cbb88b";
    a(SHAPE.box, d, 0, 0.25, 0, 13, 0.5, 4.2);
    for (let i = 0; i < 6; i++) for (const z of [-1.3, 1.3]) a(SHAPE.tube, c, -5.2 + i * 2.08, 3.4, z, 1, 6, 1);
    a(SHAPE.box, c, 0, 6.9, 0, 12.6, 1.1, 4)(SHAPE.box, d, 0, 7.6, 0, 13, 0.3, 4.4)(
      SHAPE.box,
      c,
      0,
      8.5,
      0,
      9.4,
      1.5,
      3.2,
    )(SHAPE.box, d, 0, 9.4, 0, 9.8, 0.3, 3.5);
    for (const x of [-1.2, -0.4, 0.4, 1.2])
      a(SHAPE.box, "#4e9080", x, 10.1, 0.9, 0.34, 1, 1.3)(SHAPE.box, "#4e9080", x, 10.8, 1.5, 0.28, 0.6, 0.34);
    a(SHAPE.box, "#4e9080", 0, 10, -0.7, 1.3, 1, 1)(SHAPE.box, "#4e9080", 0, 11.4, -0.7, 0.45, 1.9, 0.45)(
      SHAPE.box,
      "#4e9080",
      0,
      11.7,
      -0.75,
      1.9,
      0.8,
      0.12,
    );
  },
  tyn(a: Draw) {
    const c = "#e3cfa4",
      d = "#39414f";
    a(SHAPE.box, c, 0, 4, -4, 7, 8, 9)(SHAPE.roof, "#c4573c", 0, 8, -4, 7.4, 4, 9);
    for (const x of [-2.7, 2.7]) {
      a(SHAPE.box, c, x, 6.5, 1.4, 3, 13, 3)(SHAPE.pyramid, d, x, 17, 1.4, 3, 8, 3)(
        SHAPE.ball,
        "#efc33d",
        x,
        21.2,
        1.4,
        0.5,
        0.5,
        0.5,
      );
      for (const p of [-1, 1])
        for (const q of [-1, 1]) a(SHAPE.pyramid, d, x + p * 1.5, 14.4, 1.4 + q * 1.5, 0.8, 3.4, 0.8);
      for (const y of [7, 10.6]) a(SHAPE.box, "#5b4a3a", x, y, 2.94, 0.8, 1.8, 0.1);
    }
    a(SHAPE.box, c, 0, 4.6, 1, 2.6, 9.2, 2)(SHAPE.pyramid, "#c4573c", 0, 10.2, 1, 2.6, 2.2, 2)(
      SHAPE.box,
      "#5b4a3a",
      0,
      5,
      2.04,
      1.1,
      3,
      0.1,
    );
  },
  orloj(a: Draw) {
    const c = "#dcc79a";
    a(SHAPE.box, c, 0, 5.5, 0, 3.6, 11, 3.6)(SHAPE.box, "#b89f6f", 0, 11.1, 0, 4, 0.5, 4)(
      SHAPE.pyramid,
      "#39414f",
      0,
      13.6,
      0,
      3.8,
      4.6,
      3.8,
    );
    for (const p of [-1, 1])
      for (const q of [-1, 1]) a(SHAPE.pyramid, "#39414f", p * 1.8, 12.4, q * 1.8, 0.7, 2.2, 0.7);
    a(SHAPE.disc, "#efc33d", 0, 4.4, 1.82, 2.6, 0.14, 2.6, 0, Math.PI / 2)(
      SHAPE.disc,
      "#2d5d92",
      0,
      4.4,
      1.88,
      2.2,
      0.14,
      2.2,
      0,
      Math.PI / 2,
    )(SHAPE.disc, "#d98a4a", 0, 4.2, 1.93, 1.2, 0.14, 1.2, 0, Math.PI / 2)(
      SHAPE.disc,
      "#efc33d",
      0,
      1.8,
      1.82,
      1.8,
      0.14,
      1.8,
      0,
      Math.PI / 2,
    )(SHAPE.box, "#fff6d8", 0, 4.8, 1.99, 0.14, 1, 0.05);
  },
  palac(a: Draw) {
    const c = "#d8c7a2",
      d = "#b7a47c";
    a(SHAPE.box, c, 0, 2, 0, 11, 4, 7)(SHAPE.box, c, 0, 5, 0, 7, 7, 5.4)(SHAPE.box, c, 0, 9.5, 0, 4.6, 13, 4.6);
    for (const x of [-1.2, 0, 1.2]) a(SHAPE.box, d, x, 9.5, 2.33, 0.4, 11, 0.08);
    for (const p of [-1, 1])
      for (const q of [-1, 1])
        a(SHAPE.box, c, p * 2.2, 16, q * 2.2, 0.8, 1.8, 0.8)(SHAPE.pyramid, d, p * 2.2, 17.4, q * 2.2, 0.7, 1.2, 0.7)(
          SHAPE.box,
          c,
          p * 4.6,
          4.6,
          q * 2.8,
          1.4,
          2,
          1.4,
        );
    a(SHAPE.box, c, 0, 17, 0, 3.2, 2.6, 3.2).clock(17, 0.95, 1.62, "#26384d");
    a(SHAPE.pyramid, d, 0, 19.4, 0, 2.6, 2.4, 2.6)(SHAPE.tube, "#8f8468", 0, 22.4, 0, 0.24, 5, 0.24);
  },
  sofia(a: Draw) {
    const c = "#ffffff",
      t = "#8ec9c0",
      g = "#f0b92e",
      dome = (x: number, z: number, y: number, r: number) =>
        a(SHAPE.tube, c, x, y + 0.9, z, r * 1.5, 2.2, r * 1.5)(SHAPE.box, t, x, y + 1.95, z, r * 1.6, 0.2, r * 1.6)(
          SHAPE.onion,
          g,
          x,
          y + 2,
          z,
          r * 2.3,
          r * 2.4,
          r * 2.3,
        )(SHAPE.box, g, x, y + 2 + r * 3.1, z, 0.12, 1.1, 0.12)(SHAPE.box, g, x, y + 2 + r * 3.2, z, 0.6, 0.12, 0.12);
    a(SHAPE.box, c, 0, 3.5, 0, 10, 7, 7)(SHAPE.box, t, 0, 7.1, 0, 10.4, 0.4, 7.4);
    for (const x of [-3.6, 0, 3.6])
      a(SHAPE.box, t, x, 3.4, 3.53, 1.5, 4.6, 0.08)(SHAPE.box, "#4c6b78", x, 3.6, 3.6, 0.8, 2.6, 0.08);
    dome(0, 0, 8.4, 1.7);
    for (const x of [-3.6, 3.6]) for (const z of [-2, 2]) dome(x, z, 7, 0.95);
    a(SHAPE.box, c, 8.6, 5, 1, 3.2, 10, 3.2)(SHAPE.box, t, 8.6, 5.4, 1, 3.4, 0.4, 3.4)(
      SHAPE.box,
      t,
      8.6,
      10,
      1,
      3.6,
      0.4,
      3.6,
    );
    dome(8.6, 1, 10, 1.1);
  },
  sunflowers(a: Draw) {
    for (let i = 0; i < 7; i++)
      for (let j = 0; j < 5; j++) {
        const x = i * 1.15 + (j % 2) * 0.5,
          z = j * 1.5;
        a(SHAPE.box, "#4f9a3c", x, 0.7, z, 0.1, 1.4, 0.1)(SHAPE.disc, "#ffcb1f", x, 1.5, z, 0.85, 0.1, 0.85, 0, 1.2)(
          SHAPE.disc,
          "#6b3f22",
          x,
          1.52,
          z + 0.07,
          0.4,
          0.1,
          0.4,
          0,
          1.2,
        );
      }
  },
  basil(a: Draw) {
    const b = "#c4523c",
      w = "#fff3df",
      tower = (x: number, z: number, h: number, r: number, c1: string, c2: string) => {
        a(SHAPE.tube, b, x, h / 2, z, r * 1.7, h, r * 1.7)(SHAPE.tube, w, x, h - 0.3, z, r * 1.85, 0.4, r * 1.85)(
          SHAPE.tube,
          w,
          x,
          h * 0.55,
          z,
          r * 1.8,
          0.25,
          r * 1.8,
        )(SHAPE.onion, c1, x, h, z, r * 2.6, r * 2.5, r * 2.6);
        ring(7, (t) =>
          a(SHAPE.box, c2, x + Math.cos(t) * r * 1.2, h + r * 0.75, z + Math.sin(t) * r * 1.2, 0.24, r * 1.1, 0.24, -t),
        );
        a(SHAPE.box, "#f0b92e", x, h + r * 3.1, z, 0.12, 0.9, 0.12);
      };
    a(SHAPE.box, w, 0, 1, 0, 9.6, 2, 8);
    a(SHAPE.tube, b, 0, 6, 0, 3.6, 9, 3.6)(SHAPE.cone, "#d98d5b", 0, 14, 0, 3.8, 7.4, 3.8)(
      SHAPE.onion,
      "#f0b92e",
      0,
      17.2,
      0,
      1.5,
      1.7,
      1.5,
    );
    tower(-3.4, 2.2, 7, 1.15, "#2f9a6a", "#f3c02f");
    tower(3.4, 2.2, 7.6, 1.15, "#2f78c4", "#ffffff");
    tower(0, 3.4, 5.6, 1, "#d8432f", "#3fa583");
    tower(-3.6, -2, 8.4, 1.1, "#f3c02f", "#d8432f");
    tower(3.6, -2, 8.8, 1.1, "#3fa583", "#f3c02f");
  },
  spasskaya(a: Draw) {
    const b = "#b5402f",
      w = "#fff3df";
    a(SHAPE.box, b, 0, 4.5, 0, 4.4, 9, 4.4)(SHAPE.box, w, 0, 9.1, 0, 4.7, 0.4, 4.7)(
      SHAPE.box,
      b,
      0,
      11,
      0,
      3.4,
      3.6,
      3.4,
    ).clock(11, 1.15, 1.72, "#e8b62c");
    a(SHAPE.box, w, 0, 12.9, 0, 3.7, 0.4, 3.7)(SHAPE.pyramid, "#2f7d5b", 0, 15.6, 0, 3, 5.2, 3)(
      SHAPE.ball,
      "#d8291f",
      0,
      18.6,
      0,
      0.9,
      0.9,
      0.4,
    )(SHAPE.box, "#4a2a22", 0, 1.7, 2.22, 1.8, 3.4, 0.1);
    for (const s of [-1, 1]) {
      a(SHAPE.box, b, s * 7, 2.4, 0, 9.6, 4.8, 1.6);
      for (let i = 0; i < 6; i++) a(SHAPE.box, b, s * (3.2 + i * 1.5), 5.2, 0, 0.8, 1, 1.6);
    }
  },
  baiterek(a: Draw) {
    const w = "#f7f7f2";
    a(SHAPE.disc, "#d9e3e8", 0, 0.4, 0, 9, 0.8, 9)(SHAPE.flare, w, 0, 0.6, 0, 5, 14.6, 5);
    ring(8, (t) => {
      const c = Math.cos(t),
        s = Math.sin(t);
      a.beam("#c9d5dc", [c * 3, 0.6, s * 3], [c * 1.25, 8, s * 1.25], 0.22);
      a.beam("#c9d5dc", [c * 1.25, 8, s * 1.25], [c * 3, 15.6, s * 3], 0.22);
    });
    a(SHAPE.orb, "#f5b722", 0, 16.4, 0, 5, 5, 5)(SHAPE.disc, "#d99a12", 0, 16.2, 0, 5.15, 0.3, 5.15);
  },
  shatyr(a: Draw) {
    a(SHAPE.disc, "#cfd8dc", 0, 0.5, 0, 11, 1, 9);
    a(SHAPE.cone, "#e9f3f2", 0.4, 5.6, 0, 10, 9.6, 8, 0, 0, -0.1)(
      SHAPE.tube,
      "#aebcc4",
      1.1,
      12,
      0,
      0.2,
      4.4,
      0.2,
      0,
      0,
      -0.1,
    );
    ring(9, (t) => a.beam("#b7cdd2", [Math.cos(t) * 5, 1, Math.sin(t) * 4], [0.9, 10.3, 0], 0.12));
  },
  yurt(a: Draw) {
    a(SHAPE.tube, "#fff9ea", 0, 0.95, 0, 3.8, 1.9, 3.8)(SHAPE.tube, "#c8402f", 0, 1.75, 0, 3.86, 0.28, 3.86)(
      SHAPE.tube,
      "#2f86b8",
      0,
      0.35,
      0,
      3.84,
      0.16,
      3.84,
    )(SHAPE.cone, "#f4e8cd", 0, 2.5, 0, 4, 1.3, 4)(SHAPE.disc, "#b98452", 0, 3.1, 0, 0.9, 0.16, 0.9)(
      SHAPE.box,
      "#c8402f",
      0,
      0.85,
      1.9,
      1,
      1.6,
      0.12,
    )(SHAPE.box, "#f0b92e", 0, 0.85, 1.97, 0.5, 1, 0.06);
  },
} satisfies Record<string, (draw: Draw) => void>;
export type Sight = keyof typeof SIGHTS;
