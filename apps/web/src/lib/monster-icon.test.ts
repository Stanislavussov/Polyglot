import { DEFAULT_MONSTER, MONSTER_PART_NAMES, MONSTER_PARTS } from "@polyglot/core/learner-profile";
import { describe, expect, it } from "vitest";
import { monsterIconUrl } from "./monster-icon";

const icon = (url: string) => decodeURIComponent(url.replace("data:image/svg+xml,", ""));

describe("the browser tab's icon of a learner's monster", () => {
  it("carries its own colours, whatever the monster is built of: an icon cannot read the page's tokens", () => {
    for (const part of MONSTER_PART_NAMES) {
      for (const option of MONSTER_PARTS[part]) {
        const drawing = icon(monsterIconUrl({ ...DEFAULT_MONSTER, hair: "long", [part]: option }, () => "teal"));
        expect(drawing, `${part}: ${option}`).not.toContain("var(");
        expect(drawing).toContain("teal");
      }
    }
  });

  it("asks for the colour the learner chose", () => {
    const drawing = icon(monsterIconUrl({ ...DEFAULT_MONSTER, color: "green" }, (name) => name));
    expect(drawing).toContain('fill="--color-monster-green"');
  });
});
