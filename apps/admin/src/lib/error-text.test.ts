import { describe, expect, it } from "vitest";
import { errorText } from "./error-text";

describe("errorText", () => {
  it.each([
    ['{"error":"Give it a number first"}', "Give it a number first"],
    ['{"statusCode":404,"error":"Not Found","message":"No such plan"}', "No such plan"],
    ['{"error":[{"path":"x"}]}', '{"error":[{"path":"x"}]}'],
    ["null", "null"],
    ["Bad gateway", "Bad gateway"],
    ["", "Conflict"],
  ])("%s", (body, said) => {
    expect(errorText(body, "Conflict")).toBe(said);
  });
});
