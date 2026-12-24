import { describe, expect, it } from "vitest";
import { checkNickname, DEFAULT_MONSTER, MONSTER_PARTS, randomMonster, readMonster } from "./rules.js";

describe("a stored monster", () => {
  it("keeps the learner's parts and fills what is missing or gone with the app's own", () => {
    expect(readMonster({ body: "pear", ears: "wings", piercing: "nose" })).toEqual({
      ...DEFAULT_MONSTER,
      body: "pear",
    });
  });

  it("is the app's own monster when nothing readable is stored", () => {
    for (const value of [null, undefined, "pear", 7, []]) expect(readMonster(value)).toEqual(DEFAULT_MONSTER);
  });
});

describe("a random monster", () => {
  it("only wears parts that exist, at both ends of the draw", () => {
    for (const roll of [0, 0.5, 0.999999]) {
      const monster = randomMonster(() => roll);
      expect(readMonster(monster)).toEqual(monster);
    }
  });

  const EXTRAS = ["brows", "nose", "mark", "hair", "glasses", "earrings"] as const;
  /** A fixed sequence instead of chance, so every option comes up and the test cannot flake. */
  const crowd = () => {
    let seed = 1;
    const random = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
    return Array.from({ length: 2000 }, () => randomMonster(random));
  };

  it("wears one or two extras, never all of them at once", () => {
    const counts = crowd().map((monster) => EXTRAS.filter((part) => monster[part] !== "none").length);
    expect(new Set(counts)).toEqual(new Set([1, 2]));
  });

  it("is friendly: it has a mouth and no angry brows, scar or queasy face", () => {
    for (const monster of crowd()) {
      expect(["none", "wave"]).not.toContain(monster.mouth);
      expect(monster.brows).not.toBe("angry");
      expect(monster.mark).not.toBe("scar");
    }
  });

  it("takes turns: every other option comes up", () => {
    const monsters = crowd();
    const left = Object.entries(MONSTER_PARTS).flatMap(([part, options]) =>
      options
        .filter((option) => !monsters.some((monster) => monster[part as keyof typeof monster] === option))
        .map((option) => `${part}:${option}`),
    );
    expect(left).toEqual(["brows:angry", "mouth:none", "mouth:wave", "mark:scar"]);
  });
});

describe("a nickname", () => {
  it("is one name whatever the case, spaces around it or the way an accent is typed", () => {
    expect(checkNickname("  Bublik ")).toEqual({ ok: true, nickname: "Bublik", key: "bublik" });
    expect(checkNickname("Zoe\u0308")).toEqual(checkNickname("Zoë"));
    expect(checkNickname("ПУШОК")).toMatchObject({ key: "пушок" });
  });

  it("may have spaces, which do not make it another name", () => {
    expect(checkNickname("Brave   Crab")).toEqual({ ok: true, nickname: "Brave Crab", key: "bravecrab" });
    expect(checkNickname("BraveCrab")).toMatchObject({ key: "bravecrab" });
  });

  it("takes every alphabet we ship", () => {
    for (const name of ["Žluťoučký", "Әсем", "Їжачок", "Señor_7", "a-b"]) expect(checkNickname(name).ok).toBe(true);
  });

  it.each([
    ["ab", "length"],
    ["a".repeat(21), "length"],
    ["<b>hi", "characters"],
    ["cat😀", "characters"],
    ["12345", "characters"],
    ["Bubliк", "mixed_alphabets"],
    ["Polyglot Monster", "reserved"],
    ["ADMIN", "reserved"],
  ])("refuses %s: %s", (name, problem) => {
    expect(checkNickname(name)).toEqual({ ok: false, problem });
  });
});
