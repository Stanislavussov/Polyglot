import type { Monster } from "@polyglot/core/learner-profile";

/** The face for a moment: `smile` keeps a chosen mouth, the others borrow it and give it back. */
export type MonsterFace = "calm" | "think" | "smile" | "happy" | "open" | "yuck" | "sleep";

const PUPIL = "var(--color-monster-pupil)";
const EYE = "var(--color-monster-eye)";
const GOLD = "var(--color-monster-gold)";
const SILVER = "var(--color-monster-silver)";
const BLUSH = "var(--color-monster-blush)";
const DROP = "var(--color-monster-drop)";

const line = (d: string, width = 2.4) =>
  `<path d="${d}" fill="none" stroke="${PUPIL}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const hoop = (x: number, y: number, r: number, color = GOLD) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${PUPIL}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${color}" stroke-width="1.2"/>`;
const gem = (x: number, y: number, r: number) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${SILVER}" stroke="${PUPIL}" stroke-width="0.7"/>`;

const COLOR: Record<Monster["color"], string> = {
  blue: "var(--color-primary)",
  green: "var(--color-monster-green)",
  violet: "var(--color-monster-violet)",
  red: "var(--color-monster-red)",
  yellow: "var(--color-monster-yellow)",
  pink: "var(--color-monster-pink)",
};
const HAIR_COLOR: Record<Monster["hairColor"], string> = {
  graphite: "var(--color-monster-graphite)",
  chestnut: "var(--color-monster-chestnut)",
  ginger: "var(--color-monster-ginger)",
  blond: "var(--color-monster-blond)",
  mint: "var(--color-monster-mint)",
  pink: "var(--color-monster-rose)",
};

const BODY: Record<Monster["body"], string> = {
  classic:
    '<path d="M32 14c10.5 0 18.5 7.8 18.5 18.5v5c0 8.3-8.3 14-18.5 14s-18.5-5.7-18.5-14v-5C13.5 21.8 21.5 14 32 14z"/>',
  round: '<circle cx="32" cy="33" r="20"/>',
  tall: '<rect x="15.5" y="11" width="33" height="42" rx="16.5"/>',
  cube: '<rect x="13" y="14.5" width="38" height="37" rx="9"/>',
  pear: '<path d="M32 13c8.5 0 14 6 15 14 0.8 5.5 6 7.5 6 14.5 0 7.5-9 11-21 11s-21-3.5-21-11c0-7 5.2-9 6-14.5 1-8 6.5-14 15-14z"/>',
  ghost: '<path d="M13.5 32.5C13.5 21.8 21.5 14 32 14s18.5 7.8 18.5 18.5V53l-6.2-4-6.1 4-6.2-4-6.2 4-6.1-4-6.2 4z"/>',
};

// Each ear is a group: the wait animation turns it with a CSS transform, which would replace one set on the shape.
const ears = (left: string, right: string) =>
  `<g class="ear ear-left">${left}</g><g class="ear ear-right">${right}</g>`;
const EARS: Record<Monster["ears"], string> = {
  cat: ears('<path d="M16 28L11 7 32 21z"/>', '<path d="M48 28L53 7 32 21z"/>'),
  horns: ears('<path d="M17 27C9 21 8 12 11 5c2 7 7 10 15 12z"/>', '<path d="M47 27c8-6 9-15 6-22-2 7-7 10-15 12z"/>'),
  bear: ears('<circle cx="17.5" cy="16" r="7.5"/>', '<circle cx="46.5" cy="16" r="7.5"/>'),
  bunny: ears(
    '<rect x="17" y="-1" width="10" height="28" rx="5" transform="rotate(-10 22 27)"/>',
    '<rect x="37" y="-1" width="10" height="28" rx="5" transform="rotate(10 42 27)"/>',
  ),
  antennae: ears(
    '<path d="M25 20L19 5" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="19" cy="5" r="4"/>',
    '<path d="M39 20l6-15" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="45" cy="5" r="4"/>',
  ),
  crest: '<path d="M17 25l1-14 7 6 7-13 7 13 7-6 1 14z"/>',
};
/** Where the left earring hangs; the right one mirrors it. */
const LOBE: Record<Monster["ears"], readonly [number, number]> = {
  cat: [13.5, 18],
  horns: [12.5, 18],
  bear: [11.5, 20],
  bunny: [15, 16],
  antennae: [16.5, 8],
  crest: [14.5, 30],
};

type Spot = readonly [x: number, y: number, r: number];
interface EyeKind {
  eyes: readonly Spot[];
  /** Glasses follow the eyes: one lens each. */
  lenses: readonly Spot[];
  brows: readonly (readonly [number, number])[];
}
const PAIR: EyeKind = {
  eyes: [
    [24.5, 33.5, 7],
    [39.5, 33.5, 7],
  ],
  lenses: [
    [24.5, 33.5, 7.6],
    [39.5, 33.5, 7.6],
  ],
  brows: [
    [24.5, 23.5],
    [39.5, 23.5],
  ],
};
const EYES: Record<Monster["eyes"], EyeKind> = {
  classic: PAIR,
  sleepy: PAIR,
  one: { eyes: [[32, 30, 8.5]], lenses: [[32, 30, 9.3]], brows: [[32, 18.5]] },
  three: {
    eyes: [
      [22, 34, 5],
      [32, 28, 5.5],
      [42, 34, 5],
    ],
    lenses: [
      [22, 34, 5.8],
      [32, 28, 6.2],
      [42, 34, 5.8],
    ],
    brows: [
      [21.5, 26.3],
      [32, 20],
      [42.5, 26.3],
    ],
  },
  uneven: {
    eyes: [
      [24, 32, 8],
      [41, 34, 5],
    ],
    lenses: [
      [24, 32, 8.4],
      [41, 34, 6],
    ],
    brows: [
      [24, 21.5],
      [41, 26],
    ],
  },
  dots: {
    eyes: [
      [24.5, 33, 5],
      [39.5, 33, 5],
    ],
    lenses: [
      [24.5, 33, 6.5],
      [39.5, 33, 6.5],
    ],
    brows: [
      [24.5, 27],
      [39.5, 27],
    ],
  },
};

function drawEyes(kind: Monster["eyes"], face: MonsterFace): string {
  const { eyes } = EYES[kind];
  if (face === "happy") {
    return eyes
      .map(([x, y, r]) => line(`M${x - r * 0.6} ${y + 1.5}a${r * 0.6} ${r * 0.6} 0 0 1 ${r * 1.2} 0`, 2.6))
      .join("");
  }
  if (face === "sleep") {
    return eyes.map(([x, y, r]) => line(`M${x - r * 0.6} ${y}a${r * 0.6} ${r * 0.45} 0 0 0 ${r * 1.2} 0`)).join("");
  }
  const up = face === "think";
  const white =
    kind === "dots" ? "" : eyes.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${EYE}"/>`).join("");
  const pupils = eyes
    .map(
      ([x, y, r]) =>
        `<circle cx="${x + (up ? r * 0.25 : 0)}" cy="${y + (up ? -r * 0.35 : 0.5)}" r="${kind === "dots" ? 3 : r * 0.457}"/>`,
    )
    .join("");
  const lids =
    kind === "sleepy"
      ? `<path d="M17 33.5a7.5 7.5 0 0 1 15 0zM32 33.5a7.5 7.5 0 0 1 15 0z" fill="currentColor"/>${line("M17.5 33.5h14M32.5 33.5h14", 1.8)}`
      : "";
  return `<g class="eyes">${white}<g class="pupils" fill="${PUPIL}">${pupils}</g>${lids}</g>`;
}

/** `lean` is 1 for the left brow and -1 for the right, so a slanted pair mirrors. */
const BROWS: Record<Monster["brows"], ((x: number, y: number, lean: number) => string) | null> = {
  none: null,
  straight: (x, y) => line(`M${x - 4} ${y}h8`),
  angry: (x, y, lean) => line(`M${x - 4} ${y - 1.5 * lean}L${x + 4} ${y + 1.5 * lean}`, 2.8),
  raised: (x, y) => line(`M${x - 4} ${y}q4-4 8 0`, 2),
  thick: (x, y) => line(`M${x - 3.5} ${y + 0.5}q3.5-2 7 0`, 4),
  kind: (x, y, lean) => line(`M${x - 4} ${y + 1.3 * lean}Q${x} ${y - 1.5} ${x + 4} ${y - 1.3 * lean}`),
};

const NOSE: Record<Monster["nose"], string> = {
  none: "",
  button: `<ellipse cx="32" cy="41" rx="2.5" ry="1.9" fill="${PUPIL}" opacity="0.35"/>`,
  dog: `<path d="M29 39.5h6q0 2-3 3.5-3-1.5-3-3.5z" fill="${PUPIL}" stroke="${PUPIL}" stroke-linejoin="round"/>`,
  snout: `<ellipse cx="32" cy="41" rx="4.2" ry="2.7" fill="${BLUSH}"/><g fill="${PUPIL}"><circle cx="30.5" cy="41" r="0.8"/><circle cx="33.5" cy="41" r="0.8"/></g>`,
  clown: `<circle cx="32" cy="40.5" r="3" fill="var(--color-monster-red)" stroke="${EYE}" stroke-width="0.7"/>`,
  nostrils: `<g fill="${PUPIL}"><circle cx="30.3" cy="41" r="0.9"/><circle cx="33.7" cy="41" r="0.9"/></g>`,
};

const MOUTH: Record<Monster["mouth"], string> = {
  none: "",
  smile: line("M27 43.5q5 4.5 10 0"),
  fang: `${line("M26 43.5h12")}<path d="M33 44h4l-2 4.5z" fill="${EYE}"/>`,
  tongue: `<path d="M31.5 45H37v2a2.75 2.75 0 0 1-5.5 0z" fill="${BLUSH}"/>${line("M26 43.5q6 3 12 0")}`,
  oh: `<ellipse cx="32" cy="45.5" rx="3" ry="3.5" fill="${PUPIL}"/>`,
  wave: line("M25.5 45q2.2-3 4.4 0t4.4 0 4.4 0"),
};

function drawMouth(mouth: Monster["mouth"], face: MonsterFace): string {
  if (face === "smile") return mouth === "none" ? MOUTH.smile : MOUTH[mouth];
  if (face === "sleep") return `<ellipse cx="32" cy="45" rx="2" ry="1.6" fill="${PUPIL}"/>`;
  if (face === "yuck") return line("M26 46q2-3 4 0t4 0 4 0", 1.8);
  if (face === "open") {
    return `<ellipse cx="32" cy="45" rx="6.5" ry="4.6" fill="${PUPIL}"/><path d="M27.8 41.6l1.4 2.4 1.4-2.8zM33.4 41.2l1.4 2.8 1.4-2.4z" fill="${EYE}"/>`;
  }
  if (face === "happy") {
    const kept =
      mouth === "fang"
        ? `<path d="M34 45h3.6l-2 4z" fill="${EYE}"/>`
        : mouth === "tongue"
          ? `<path d="M30 45.5h5v2.3a2.5 2.5 0 0 1-5 0z" fill="${BLUSH}"/>`
          : "";
    return kept + line("M25 42.5q7 7 14 0");
  }
  return MOUTH[mouth];
}

const dots = (spots: readonly (readonly [number, number])[]) =>
  spots.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.8"/>`).join("");
const MARK: Record<Monster["mark"], string> = {
  none: "",
  freckles: `<g fill="${PUPIL}" opacity="0.5">${dots([
    [18, 41],
    [20.5, 42.5],
    [18.5, 44],
    [46, 41],
    [43.5, 42.5],
    [45.5, 44],
  ])}</g>`,
  blush: `<g fill="${BLUSH}" opacity="0.8"><ellipse cx="19.5" cy="42.5" rx="3.2" ry="2"/><ellipse cx="44.5" cy="42.5" rx="3.2" ry="2"/></g>`,
  scar: line("M42 45.5l5-4M43 42.3l1.8 2.2M45.2 40.6l1.8 2.2", 1.1),
  mole: `<circle cx="40.5" cy="42.5" r="1.2" fill="${PUPIL}"/>`,
  whiskers: line("M22 42.5l-9-1.5M22 44.5l-9 1.2M42 42.5l9-1.5M42 44.5l9 1.2", 1.1),
};

const CAP = '<path d="M16 25C16 14 23 9.5 32 9.5S48 14 48 25c-4-5-9-7.5-16-7.5S20 20 16 25z"/>';
/** `back` is drawn behind the head. */
const HAIR: Record<Monster["hair"], { front: string; back?: string }> = {
  none: { front: "" },
  fringe: { front: '<path d="M15 27C14 14 22 9 32 9s18 5 17 18c-3-3-5-6-6-8-4 2-18 2-22 0-1 2-3 5-6 8z"/>' },
  mohawk: { front: '<path d="M26 19L23 4l5 4 4-11 4 11 5-4-3 15q-6-2-12 0z"/>' },
  curls: {
    front:
      '<circle cx="18.5" cy="21" r="5"/><circle cx="24" cy="14.5" r="5.5"/><circle cx="32" cy="12" r="6"/><circle cx="40" cy="14.5" r="5.5"/><circle cx="45.5" cy="21" r="5"/>',
  },
  bunches: {
    front: `${CAP}<ellipse cx="10" cy="31" rx="4.5" ry="8.5" transform="rotate(12 10 31)"/><ellipse cx="54" cy="31" rx="4.5" ry="8.5" transform="rotate(-12 54 31)"/>`,
  },
  bun: { front: `${CAP}<circle cx="32" cy="5.5" r="6"/>` },
  long: {
    front: '<path d="M14 30C14 15 22 9 32 9s18 6 18 21c-7-2-14-7-18-14-4 7-11 12-18 14z"/>',
    back: '<path d="M9 52V28C9 14 20 8 32 8s23 6 23 20v24z"/>',
  },
  spiky: { front: '<path d="M16 24l-2-9 7 2 1-8 6 4 4-7 4 7 6-4 1 8 7-2-2 9c-8-7-24-7-32 0z"/>' },
  afro: { front: CAP, back: '<circle cx="32" cy="20" r="21"/>' },
};

function arms(lenses: readonly Spot[]): string {
  const first = lenses[0];
  const last = lenses.at(-1);
  if (!first || !last) return "";
  return line(
    `M${first[0] - first[2]} ${first[1]}L15 ${first[1] - 1.5}M${last[0] + last[2]} ${last[1]}L49 ${last[1] - 1.5}`,
    1.5,
  );
}
const lens = ([x, y, r]: Spot, color = PUPIL) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${EYE}" fill-opacity="0.15" stroke="${color}" stroke-width="1.7"/>`;
const GLASSES: Record<Monster["glasses"], ((lenses: readonly Spot[]) => string) | null> = {
  none: null,
  round: (lenses) => arms(lenses) + lenses.map((spot) => lens(spot)).join(""),
  square: (lenses) =>
    arms(lenses) +
    lenses
      .map(
        ([x, y, r]) =>
          `<rect x="${x - r}" y="${y - r * 0.85}" width="${2 * r}" height="${r * 1.7}" rx="1.5" fill="${EYE}" fill-opacity="0.15" stroke="${PUPIL}" stroke-width="1.7"/>`,
      )
      .join(""),
  dark: (lenses) =>
    arms(lenses) +
    lenses
      .map(
        ([x, y, r]) =>
          `<path d="M${x - r} ${y - r * 0.6}h${2 * r}v${r * 0.5}a${r} ${r * 0.95} 0 0 1 ${-2 * r} 0z" fill="${PUPIL}" stroke="${PUPIL}" stroke-linejoin="round"/><path d="M${x - r * 0.5} ${y + r * 0.3}l${r * 0.6} ${-r * 0.6}" stroke="${EYE}" stroke-width="1.1" stroke-linecap="round" opacity="0.7"/>`,
      )
      .join(""),
  monocle: (lenses) => {
    const spot = lenses.at(-1);
    if (!spot) return "";
    const [x, y, r] = spot;
    return `${lens(spot, GOLD)}<path d="M${x + r * 0.7} ${y + r * 0.7}q4 5 1 10" fill="none" stroke="${GOLD}" stroke-width="1"/>`;
  },
  cinema: (lenses) =>
    arms(lenses) +
    lenses
      .map(
        ([x, y, r], index) =>
          `<rect x="${x - r}" y="${y - r * 0.8}" width="${2 * r}" height="${r * 1.6}" rx="1" fill="${index % 2 ? DROP : "var(--color-monster-red)"}" fill-opacity="0.55" stroke="${EYE}" stroke-width="1.7"/>`,
      )
      .join(""),
};

const EARRINGS: Record<Monster["earrings"], ((x: number, y: number) => string) | null> = {
  none: null,
  hoops: (x, y) => hoop(x, y + 3, 3),
  studs: (x, y) => gem(x, y, 1.7),
  drops: (x, y) =>
    `<path d="M${x} ${y}q4.5 6 0 8.5-4.5-2.5 0-8.5z" fill="${DROP}" stroke="${PUPIL}" stroke-width="0.8"/>`,
  stars: (x, y) =>
    `<path d="M${x} ${y}l1.3 2.7 3 .4-2.2 2.1.5 3-2.6-1.4-2.6 1.4.5-3-2.2-2.1 3-.4z" fill="${GOLD}" stroke="${PUPIL}" stroke-width="0.7" stroke-linejoin="round"/>`,
  single: (x, y) => (x < 32 ? hoop(x, y + 3.5, 3.5) : ""),
};

export function monsterColor(monster: Monster): string {
  return COLOR[monster.color];
}

const paintHair = (monster: Monster, shape?: string): string =>
  shape ? `<g fill="${HAIR_COLOR[monster.hairColor]}">${shape}</g>` : "";

/** The ears one by one, for a picture that moves them itself; null for a crest, which is one piece. */
export function monsterEars(monster: Monster): readonly [left: string, right: string] | null {
  const pair = /^<g class="ear ear-left">(.*)<\/g><g class="ear ear-right">(.*)<\/g>$/.exec(EARS[monster.ears]);
  return pair?.[1] && pair[2] ? [pair[1], pair[2]] : null;
}

/** The monster from behind: no face, and the hair covers the back of the head. Ears that move are left out. */
export function drawMonsterBack(monster: Monster): string {
  const { front, back } = HAIR[monster.hair];
  const [lobeX, lobeY] = LOBE[monster.ears];
  const earring = EARRINGS[monster.earrings];
  const shapes = [
    monsterEars(monster) ? "" : EARS[monster.ears],
    BODY[monster.body],
    paintHair(monster, front),
    paintHair(monster, back),
    earring ? earring(lobeX, lobeY) + earring(64 - lobeX, lobeY) : "",
  ].join("");
  // Mirrored, or a single earring would change ears when the monster turns round.
  return `<g transform="translate(64 0) scale(-1 1)">${shapes}</g>`;
}

/** The monster as SVG in a 64-unit box, from fixed shapes only: nothing a learner typed ever gets in here. */
export function drawMonster(monster: Monster, face: MonsterFace = "calm", { ears = true } = {}): string {
  const { front, back } = HAIR[monster.hair];
  const hair = (shape?: string) => paintHair(monster, shape);
  const { brows, lenses } = EYES[monster.eyes];
  const [lobeX, lobeY] = LOBE[monster.ears];
  // A nose needs room above the mouth.
  const drop = monster.nose === "none" ? 0 : 1.5;
  const brow = BROWS[monster.brows];
  const glasses = GLASSES[monster.glasses]?.(lenses) ?? "";
  // Dark glasses would hide the glad eyes, so they go up on the forehead.
  const lift = monster.glasses === "dark" && face === "happy" ? -13 : 0;
  const earring = EARRINGS[monster.earrings];
  return [
    hair(back),
    ears || !monsterEars(monster) ? EARS[monster.ears] : "",
    BODY[monster.body],
    MARK[monster.mark],
    hair(front),
    drawEyes(monster.eyes, face),
    brow ? brows.map(([x, y]) => brow(x, y, x < 32 ? 1 : -1)).join("") : "",
    `<g transform="translate(0 ${drop})">${drawMouth(monster.mouth, face)}</g>`,
    NOSE[monster.nose],
    glasses && `<g transform="translate(0 ${lift})">${glasses}</g>`,
    earring ? earring(lobeX, lobeY) + earring(64 - lobeX, lobeY) : "",
  ].join("");
}
