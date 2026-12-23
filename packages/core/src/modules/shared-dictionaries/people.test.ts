/**
 * Spec — names of joined dictionaries.
 * A member's copy is called as the admin's one; a name they already use gets a number, and never passes the limit.
 */
import { describe, expect, it } from "vitest";
import { MAX_DICTIONARY_NAME_LENGTH } from "../vocabulary/dictionary-name.js";
import { freeDictionaryName } from "./people.js";

const named = (...names: string[]) => names.map((name, id) => ({ id, name }));

describe("freeDictionaryName", () => {
  it("keeps the admin's name when it is free", () => {
    expect(freeDictionaryName("Kitchen", named("My words"))).toBe("Kitchen");
  });

  it("numbers a name the learner already uses, whatever its letter case", () => {
    expect(freeDictionaryName("Kitchen", named("kitchen", "Kitchen 2"))).toBe("Kitchen 3");
  });

  it("shortens a name that has no room for the number", () => {
    const long = "x".repeat(MAX_DICTIONARY_NAME_LENGTH);
    const name = freeDictionaryName(long, named(long));
    expect(name).toBe(`${"x".repeat(MAX_DICTIONARY_NAME_LENGTH - 2)} 2`);
  });
});
