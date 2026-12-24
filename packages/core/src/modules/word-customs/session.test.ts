/**
 * Spec — playing "Word customs":
 *
 * 1. A real passport is let in; a fake is caught only by its forged line, never by the other one.
 * 2. A word missed on its first try comes once more after all the others; a second miss lets it go.
 * 3. The result counts first tries only.
 */
import { describe, expect, it } from "vitest";
import {
  type CustomsChoice,
  type CustomsItem,
  createCustomsSession,
  customsFinished,
  playCustoms,
  shownLine,
} from "./session.js";

const real: CustomsItem = {
  id: "give up",
  entryId: null,
  meaning: "сдаться",
  example: "Don't give up!",
  forged: null,
  note: "",
};
const fake: CustomsItem = { ...real, id: "stool", meaning: "табурет", forged: { line: "meaning", text: "кресло" } };

const play = (items: CustomsItem[], choices: CustomsChoice[]) =>
  choices.reduce((session, choice) => playCustoms(session, choice).session, createCustomsSession(items));

describe("checking a passport", () => {
  it.each<[CustomsItem, CustomsChoice, string]>([
    [real, "pass", "right"],
    [real, "meaning", "missed"],
    [fake, "meaning", "right"],
    [fake, "example", "missed"],
    [fake, "pass", "missed"],
  ])("%o, %s: %s", (item, choice, result) => {
    expect(playCustoms(createCustomsSession([item]), choice).result).toBe(result);
  });

  it("shows the forged text in place of the true one, and only there", () => {
    expect(shownLine(fake, "meaning")).toBe("кресло");
    expect(shownLine(fake, "example")).toBe(fake.example);
  });
});

describe("a missed word", () => {
  it("comes back after the others, and leaves after its second try however it went", () => {
    const missed = play([fake, real], ["pass", "pass"]);
    expect(customsFinished(missed)).toBe(false);
    expect(missed.items[missed.index]).toBe(fake);
    expect(customsFinished(playCustoms(missed, "pass").session)).toBe(true);
  });

  it("stays missed in the result when the second try is right", () => {
    const over = play([fake, real], ["pass", "pass", "meaning"]);
    expect(over.results).toEqual(["missed", "right"]);
    expect(playCustoms(over, "pass")).toEqual({ session: over, result: null });
  });
});
