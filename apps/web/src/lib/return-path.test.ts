import { describe, expect, it } from "vitest";
import { afterLogin, loginUrl } from "./return-path";

describe("returning to the page a lost session interrupted", () => {
  it("sends the learner to the login with the page they were on", () => {
    expect(loginUrl("/dictionary/", "?page=2")).toBe("/login/?next=%2Fdictionary%2F%3Fpage%3D2");
  });

  it("brings them back to that page after signing in", () => {
    expect(afterLogin("?next=%2Fdictionary%2F%3Fpage%3D2")).toBe("/dictionary/?page=2");
  });

  it.each([
    "",
    "?next=https%3A%2F%2Fevil.test%2F",
    "?next=%2F%2Fevil.test",
    "?next=%2Flogin%2F",
    "?next=javascript%3Aalert(1)",
  ])("lands on Translate for anything but a page of this site (%s)", (search) => {
    expect(afterLogin(search)).toBe("/translate/");
  });
});
