import { DEFAULT_WORD_PICKER_PRESETS } from "@polyglot/core";
import { expect, it } from "vitest";
import { TOPIC_ICONS } from "./topic-icons";

it("gives every topic we ship an icon of its own", () => {
  const icons = DEFAULT_WORD_PICKER_PRESETS.map((preset) => TOPIC_ICONS[preset.slug]);
  expect(icons).not.toContain(undefined);
  expect(new Set(icons).size).toBe(DEFAULT_WORD_PICKER_PRESETS.length);
});
