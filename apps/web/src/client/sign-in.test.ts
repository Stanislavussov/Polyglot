import { describe, expect, it } from "vitest";
import { passkeyFailure } from "./sign-in";

const named = (name: string) => Object.assign(new Error("x"), { name });

describe("passkeyFailure", () => {
  it.each([
    ["NotAllowedError", "cancelled"],
    ["AbortError", "cancelled"],
    ["InvalidStateError", "on-device"],
    ["ApiError", "failed"],
  ])("%s is %s", (name, failure) => {
    expect(passkeyFailure(named(name))).toBe(failure);
  });

  it("anything else failed", () => {
    expect(passkeyFailure("no")).toBe("failed");
  });
});
