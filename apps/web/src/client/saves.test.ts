/**
 * Spec — saving a suggested word (once however often it is pressed, a failure at its own row: use-game-phrases.test.ts):
 *
 * 1. A word is shown as being saved until the server answers.
 * 2. A used-up day is told apart from any other failure, and a later failure of another kind does not repeat it.
 */
import { describe, expect, it } from "vitest";
import { ApiError } from "../lib/api-error";
import { createSaves } from "./saves";

const refuse = (error: Error) => () => Promise.reject(error);

describe("createSaves", () => {
  it("shows a word as being saved until the server answers", async () => {
    const saves = createSaves();
    const done = saves.save("en:job", async () => undefined);
    expect([saves.get().saving.has("en:job"), saves.get().saved.has("en:job")]).toEqual([true, false]);
    await done;
    expect([saves.get().saving.has("en:job"), saves.get().saved.has("en:job")]).toEqual([false, true]);
  });

  it("tells a used-up day from any other failure", async () => {
    const saves = createSaves();
    await saves.save("a", refuse(new ApiError(429, { code: "limit", resetAt: "2026-12-26T00:00:00Z" })));
    expect([saves.get().failed, saves.get().limit]).toEqual(["a", { resetAt: "2026-12-26T00:00:00Z" }]);
    await saves.save("b", refuse(new Error("offline")));
    expect([saves.get().failed, saves.get().limit]).toEqual(["b", null]);
  });
});
