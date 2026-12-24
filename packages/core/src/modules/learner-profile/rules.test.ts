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
    expect(randomMonster(() => 0.999999).hair).toBe(MONSTER_PARTS.hair.at(-1));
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
