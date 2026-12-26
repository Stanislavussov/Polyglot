import { describe, expect, it } from "vitest";
import { popoverTop } from "./visible-spot";

const button = (top: number) => ({ top, height: 48 });
const screen = { top: 0, height: 844 };

describe("where a tall popover starts", () => {
  it("under its button when there is room", () => expect(popoverTop(button(100), screen, 400)).toBe(156));
  it("over it when there is room only there", () => expect(popoverTop(button(626), screen, 400)).toBe(218));
  it("across it when neither side has the room", () => expect(popoverTop(button(400), screen, 472)).toBe(356));

  it("above the keyboard when the button is behind it", () =>
    expect(popoverTop(button(626), { top: 0, height: 508 }, 400)).toBe(92));

  it("inside what is visible once the phone scrolls the page under the keyboard", () =>
    expect(popoverTop(button(626), { top: 200, height: 508 }, 400)).toBe(218));

  it("at the top edge when the popover is taller than what is visible", () =>
    expect(popoverTop(button(300), { top: 80, height: 180 }, 472)).toBe(96));
});
