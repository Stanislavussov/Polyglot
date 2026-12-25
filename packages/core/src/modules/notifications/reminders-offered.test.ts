import { describe, expect, it } from "vitest";
import { remindersOffered } from "./reminders-offered.js";

describe("remindersOffered", () => {
  it("offers reminders to whoever has Telegram, and leaves them to whoever already gets them in the app", () => {
    expect(remindersOffered(42, "bot")).toBe(true);
    expect(remindersOffered(42, "web")).toBe(true);
    expect(remindersOffered(null, "bot")).toBe(false);
    expect(remindersOffered(null, "web")).toBe(true);
  });
});
