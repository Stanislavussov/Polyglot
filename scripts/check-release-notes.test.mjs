import { describe, expect, it } from "vitest";
import { parseBullets, validateQueue } from "./check-release-notes.mjs";

describe("validateQueue", () => {
  const files = { "en.md": "- First change.\n- Second change.", "ru.md": "- Первое.\n- Второе." };
  const read = (source) => (name) => source[name] ?? null;

  it("passes when every required language matches the English spine", () => {
    expect(validateQueue(["en", "ru"], read(files))).toEqual([]);
  });

  it("fails an empty English spine", () => {
    expect(validateQueue(["en", "ru"], read({ "en.md": "# Unreleased — en" }))).toHaveLength(1);
  });

  it("fails a missing required language", () => {
    const problems = validateQueue(["en", "ru"], read({ "en.md": files["en.md"] }));

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("ru.md is missing");
  });

  it("fails a translation that is out of step with English", () => {
    const problems = validateQueue(["en", "ru"], read({ ...files, "ru.md": "- Первое." }));

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("has 1 note(s), en.md has 2");
  });
});

describe("parseBullets", () => {
  it("matches the bot's parser: one bullet is one note", () => {
    expect(parseBullets("# Title\n\nProse.\n\n- One.\n- Two.\n")).toEqual(["One.", "Two."]);
  });
});
