/**
 * Spec — friends on the picture of the climb:
 * - a friend stands where they are in the language of the page, or in their own when they do not learn it;
 * - one who has begun nothing, or has not said yes, is not drawn;
 * - faces never cover each other and stay inside the picture, however many stand on one spot.
 */
import { DEFAULT_MONSTER } from "@polyglot/core/learner-profile";
import { describe, expect, it } from "vitest";
import { climbersOn, placeFor } from "./climb-together";
import type { ClimbPlace, Companion } from "./types";

const place = (lang: string, level: ClimbPlace["level"], stepsDone = 0): ClimbPlace => ({
  lang,
  level,
  stepsDone,
  steps: 10,
});
const friend = (id: number, ...places: ClimbPlace[]): Companion => ({
  id,
  nickname: `n${id}`,
  monster: DEFAULT_MONSTER,
  state: "together",
  climb: { places, studiedToday: false },
});

describe("a friend on the climb", () => {
  it("stands where they are in this language, or in their own", () => {
    const both = friend(1, place("de", "A1"), place("en", "B2"));
    expect(placeFor(both, "en")?.level).toBe("B2");
    expect(placeFor(both, "fr")?.level).toBe("A1");
  });

  it("is not drawn with nothing begun, nor before the yes", () => {
    expect(climbersOn("en", [friend(1), { ...friend(2), state: "asked", climb: null }])).toEqual([]);
  });

  it.each(["A1", "C2"] as const)("five on one spot of %s neither cover each other nor leave the picture", (level) => {
    const faces = climbersOn(
      "en",
      [1, 2, 3, 4, 5].map((id) => friend(id, place("en", level, 10))),
    ).map(({ face }) => face[0]);
    for (let i = 1; i < faces.length; i++) expect(faces[i] - faces[i - 1]).toBeGreaterThanOrEqual(18);
    expect(Math.min(...faces)).toBeGreaterThan(10);
    expect(Math.max(...faces)).toBeLessThanOrEqual(310);
  });
});
