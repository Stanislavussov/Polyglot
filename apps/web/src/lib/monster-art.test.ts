import { DEFAULT_MONSTER, MONSTER_PART_NAMES, MONSTER_PARTS, type Monster } from "@polyglot/core/learner-profile";
import { describe, expect, it } from "vitest";
import { drawMonster, type MonsterFace } from "./monster-art";

const FACES: MonsterFace[] = ["calm", "think", "smile", "happy", "open", "yuck"];
const BROKEN = /NaN|undefined|null|\[object/;

describe("a drawn monster", () => {
  it("looks different for every option of every part", () => {
    for (const part of MONSTER_PART_NAMES) {
      // Hair colour shows only on hair; the body's colour comes from monsterColor, not from the drawing.
      if (part === "color") continue;
      const base: Monster = { ...DEFAULT_MONSTER, hair: "long" };
      const drawings = MONSTER_PARTS[part].map((option) => drawMonster({ ...base, [part]: option }));
      expect(new Set(drawings).size, part).toBe(MONSTER_PARTS[part].length);
    }
  });

  it("has no broken numbers in any face, whichever eyes the glasses, brows and piercings follow", () => {
    for (const face of FACES)
      for (const eyes of MONSTER_PARTS.eyes)
        for (const glasses of MONSTER_PARTS.glasses)
          for (const brows of MONSTER_PARTS.brows)
            for (const piercing of MONSTER_PARTS.piercing)
              expect(drawMonster({ ...DEFAULT_MONSTER, eyes, glasses, brows, piercing }, face)).not.toMatch(BROKEN);
  });

  it("keeps the parts the wait animations move", () => {
    const drawing = drawMonster(DEFAULT_MONSTER);
    for (const name of ["ear ear-left", "ear ear-right", "eyes", "pupils"])
      expect(drawing).toContain(`class="${name}"`);
  });

  it("smiles with its own fang and gives the chosen mouth back", () => {
    const fanged: Monster = { ...DEFAULT_MONSTER, mouth: "fang" };
    expect(drawMonster(fanged, "happy")).not.toBe(drawMonster({ ...fanged, mouth: "smile" }, "happy"));
    expect(drawMonster(fanged, "smile")).toBe(drawMonster(fanged, "calm"));
  });
});
