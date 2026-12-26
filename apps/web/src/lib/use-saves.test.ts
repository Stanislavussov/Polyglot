/**
 * Spec — saving a suggested word (once however often it is pressed, a failure at its own row: use-game-phrases.test.ts):
 *
 * 1. A word is shown as being saved until the server answers.
 * 2. A used-up day is told apart from any other failure, and a later failure of another kind does not repeat it.
 */
import { describe, expect, it } from "vitest";
import { ApiError } from "../platform/api";
import { useSaves } from "./use-saves";

const refuse = (error: Error) => () => Promise.reject(error);

describe("useSaves", () => {
  it("shows a word as being saved until the server answers", async () => {
    const saves = useSaves();
    const done = saves.save("en:job", async () => undefined);
    expect([saves.saving.value.has("en:job"), saves.saved.value.has("en:job")]).toEqual([true, false]);
    await done;
    expect([saves.saving.value.has("en:job"), saves.saved.value.has("en:job")]).toEqual([false, true]);
  });

  it("tells a used-up day from any other failure", async () => {
    const saves = useSaves();
    await saves.save("a", refuse(new ApiError(429, { code: "limit", resetAt: "2026-12-26T00:00:00Z" })));
    expect([saves.failed.value, saves.limit.value]).toEqual(["a", { resetAt: "2026-12-26T00:00:00Z" }]);
    await saves.save("b", refuse(new Error("offline")));
    expect([saves.failed.value, saves.limit.value]).toEqual(["b", null]);
  });
});
