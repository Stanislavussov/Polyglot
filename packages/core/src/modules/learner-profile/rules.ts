/**
 * What a learner's monster can be built from, and what a nickname may look like. Ships to the browser through
 * `@polyglot/core/learner-profile`, so it imports nothing. The drawings live in the web app; this file only names them.
 */

/** Ids are stored with the learner: rename or drop one and every monster wearing it falls back to the first option. */
export const MONSTER_PARTS = {
  body: ["classic", "round", "tall", "cube", "pear", "ghost"],
  ears: ["cat", "horns", "bear", "bunny", "antennae", "crest"],
  color: ["blue", "green", "violet", "red", "yellow", "pink"],
  eyes: ["classic", "one", "three", "uneven", "sleepy", "dots"],
  brows: ["none", "straight", "angry", "raised", "thick", "kind"],
  nose: ["none", "button", "dog", "snout", "clown", "nostrils"],
  mouth: ["none", "smile", "fang", "tongue", "oh", "wave"],
  mark: ["none", "freckles", "blush", "scar", "mole", "whiskers"],
  hair: ["none", "fringe", "mohawk", "curls", "bunches", "bun", "long", "spiky", "afro"],
  hairColor: ["graphite", "chestnut", "ginger", "blond", "mint", "pink"],
  glasses: ["none", "round", "square", "dark", "monocle", "cinema"],
  earrings: ["none", "hoops", "studs", "drops", "stars", "single"],
} as const;

export type MonsterPart = keyof typeof MONSTER_PARTS;
export type Monster = { [P in MonsterPart]: (typeof MONSTER_PARTS)[P][number] };

export const MONSTER_PART_NAMES = Object.keys(MONSTER_PARTS) as MonsterPart[];

function build(pick: (part: MonsterPart) => string): Monster {
  return Object.fromEntries(MONSTER_PART_NAMES.map((part) => [part, pick(part)])) as Monster;
}

/** The app's own monster: the first option of every part. */
export const DEFAULT_MONSTER: Monster = build((part) => MONSTER_PARTS[part][0]);

/** Reads a stored monster; a part that is missing or no longer exists becomes the app's own one. */
export function readMonster(value: unknown): Monster {
  const stored = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  return build((part) => MONSTER_PARTS[part].find((option) => option === stored[part]) ?? MONSTER_PARTS[part][0]);
}

// A random monster wears one or two of these: with more, everything lands on one face and all monsters look alike.
const EXTRAS: readonly MonsterPart[] = ["brows", "nose", "mark", "hair", "glasses", "earrings"];

// A random monster is friendly, and children meet it too. These stay in the builder for whoever picks them.
const NOT_BY_CHANCE: { readonly [P in MonsterPart]?: readonly Monster[P][] } = {
  brows: ["angry"],
  mouth: ["wave"],
  mark: ["scar"],
};

/** `random` returns [0, 1): `Math.random` in the app, fixed in tests. */
export function randomMonster(random: () => number): Monster {
  const draw = <T>(from: readonly T[]): T => from[Math.floor(random() * from.length)] as T;
  const first = draw(EXTRAS);
  const worn = random() < 0.5 ? [first] : [first, draw(EXTRAS.filter((part) => part !== first))];
  return build((part) => {
    if (EXTRAS.includes(part) && !worn.includes(part)) return "none";
    const unwanted: readonly string[] = ["none", ...(NOT_BY_CHANCE[part] ?? [])];
    return draw(MONSTER_PARTS[part].filter((option) => !unwanted.includes(option)));
  });
}

export const NICKNAME_MIN = 3;
export const NICKNAME_MAX = 20;

export type NicknameProblem = "length" | "characters" | "mixed_alphabets" | "reserved";
export type NicknameCheck = { ok: true; nickname: string; key: string } | { ok: false; problem: NicknameProblem };

// Names that would read as the service speaking.
const RESERVED = new Set(["polyglot", "polyglotmonster", "admin", "administrator", "support", "moderator"]);

/** `key` is what must be unique: "Brave Crab", "brave crab" and "BraveCrab" are one name. */
export function checkNickname(raw: string): NicknameCheck {
  const nickname = raw.normalize("NFC").trim().replace(/\s+/g, " ");
  const length = [...nickname].length;
  if (length < NICKNAME_MIN || length > NICKNAME_MAX) return { ok: false, problem: "length" };
  if (!/^[\p{L}\p{M}\p{Nd} _-]+$/u.test(nickname) || !/\p{L}/u.test(nickname))
    return { ok: false, problem: "characters" };
  // Latin "a" and Cyrillic "а" look the same: a mixed name could pass for someone else's.
  if (/\p{Script=Latin}/u.test(nickname) && /\p{Script=Cyrillic}/u.test(nickname)) {
    return { ok: false, problem: "mixed_alphabets" };
  }
  const key = nickname.normalize("NFKC").toLowerCase().replaceAll(" ", "");
  if (RESERVED.has(key.replace(/[_-]/g, ""))) return { ok: false, problem: "reserved" };
  return { ok: true, nickname, key };
}
