/**
 * Spec: the card stays inside the window — under the word when it fits, else above, else as low as
 * it can; it does not change sides once told to stay; and every refusal of the server becomes one plain
 * sentence.
 */
import { describe, expect, it } from "vitest";
import { failureOf } from "./failure.js";
import { placeCard } from "./place.js";

const view = { width: 400, height: 600 };
const card = { width: 320, height: 200 };

describe("placeCard", () => {
  it.each([
    ["under the word", { left: 20, top: 100, width: 50, height: 20 }, { left: 20, top: 128 }],
    ["above a word near the bottom", { left: 20, top: 560, width: 50, height: 20 }, { left: 20, top: 352 }],
    ["inside the right edge", { left: 390, top: 100, width: 50, height: 20 }, { left: 72, top: 128 }],
    ["in the corner when the word has no place", null, { left: 72, top: 8 }],
  ])("%s", (_name, word, expected) => {
    expect(placeCard(word, card, view)).toEqual(expected);
  });

  it("never leaves the window, even when neither side has room", () => {
    const { top } = placeCard({ left: 0, top: 100, width: 10, height: 400 }, { width: 320, height: 300 }, view);
    expect(top).toBe(292);
  });
});

describe("placeCard with a side to keep", () => {
  it("grows upwards over the word rather than jumping to the other side", () => {
    const word = { left: 20, top: 350, width: 50, height: 20 };
    const grown = { width: 320, height: 300 };
    expect(placeCard(word, grown, view).top).toBe(42);
    expect(placeCard(word, grown, view, "below").top).toBe(292);
  });
});

describe("failureOf", () => {
  it.each([
    ["lookup", 401, {}, "disconnected"],
    ["lookup", 429, { code: "limit" }, "errLimit"],
    ["save", 429, { code: "limit", reason: "plan" }, "errSaveLimit"],
    // The per-minute guard has a code of its own: waiting a moment helps, a plan does not.
    ["lookup", 429, { code: "FST_ERR_RATE_LIMIT" }, "errGeneral"],
    ["lookup", 422, { code: "rejected", reason: "sentence" }, "errSentence"],
    ["lookup", 422, { code: "rejected", reason: "emoji" }, "errEmpty"],
    ["lookup", 422, { code: "no_languages" }, "errNoLanguages"],
    ["lookup", 422, { code: "unknown_word" }, "errUnknown"],
    ["detail", 422, { code: "unknown_word" }, "errNoDetail"],
    ["detail", 403, { code: "locked" }, "errLocked"],
    ["detail", 429, { code: "limit" }, "errLimit"],
    ["save", 422, { code: "cannot_save" }, "errCannotSave"],
    ["lookup", 504, { code: "timeout" }, "errGeneral"],
    ["lookup", 502, {}, "errGeneral"],
  ] as const)("%s %i %o → %s", (action, status, body, expected) => {
    expect(failureOf(action, status, body)).toBe(expected);
  });
});
