/**
 * Spec — saying the word, and guessing it:
 *
 * 1. A description gives the word away when it holds the word itself, whatever its case, accents, article or ending.
 * 2. A phrase is given away only whole: "wall" may help to describe a "party wall".
 * 3. A short or merely similar word is not the word.
 * 4. A guess is right whatever its article, case or accents, and only then.
 */
import { describe, expect, it } from "vitest";
import { sameWord, spokenWord } from "./rules.js";

describe("spokenWord", () => {
  it.each([
    ["A formal Interview with a person", "interview", "Interview"],
    ["what an interviewer does", "interview", "interviewer"],
    ["melon je ovoce", "melón", "melon"],
    ["Das Haus ist groß", "das Haus", "Haus"],
    ["это большие дома, дом", "дом", "дом"],
    ["you schovat something", "schovat se", "schovat"],
    ["готовлюсь к собеседованию", "собеседование", "собеседованию"],
    ["I get out of bed and stand up", "get up", "get up"],
    ["a wall for a party", "party wall", "party wall"],
  ])("hears it in %j", (description, word, said) => {
    expect(spokenWord(description, word)).toBe(said);
  });

  it.each([
    ["A wall that is common to two houses", "party wall"],
    ["a formal meeting with internal people", "interview"],
    ["one of a category of animals", "cat"],
    ["the place where you live", "das Haus"],
    ["You can hear it beating inside your chest", "heart"],
    ["a party is not one", "part"],
    ["somebody who teaches in a school", "teacher"],
    ["You do it when you get out of bed", "get up"],
    ["", "dog"],
  ])("does not hear it in %j", (description, word) => {
    expect(spokenWord(description, word)).toBeNull();
  });
});

describe("sameWord", () => {
  it.each([
    ["Haus", "das Haus"],
    ["to run", "run"],
    ["melon", "Melón"],
    ["ombrello", "l'ombrello"],
    ["bát", "bát se"],
    ["uczyć się", "uczyć"],
    ["waschen", "sich waschen"],
    ["schovat", "schovat (dokonavý vid)"],
  ])("takes %j for %j", (a, b) => expect(sameWord(a, b)).toBe(true));

  it.each([
    ["teacher", "teach"],
    ["wall", "party wall"],
    ["", ""],
  ])("does not take %j for %j", (a, b) => expect(sameWord(a, b)).toBe(false));
});
