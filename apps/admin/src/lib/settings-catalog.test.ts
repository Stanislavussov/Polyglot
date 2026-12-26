/**
 * Spec — the settings the panel explains.
 * 1. Every setting the API keeps has a name and an explanation, and nothing is explained that the API does not keep.
 * 2. The address opens a tab, or one setting in it; an unknown one opens nothing.
 */
import {
  aiDefaultsSchema,
  dictionarySettingsSchema,
  motivationSettingsSchema,
  notificationSettingsSchema,
  videoVocabularySettingsSchema,
} from "@polyglot/admin-contracts";
import { describe, expect, it } from "vitest";
import { SETTINGS_TABS, settingsHref, settingsPlace } from "./settings-catalog";

const tab = (key: string) => {
  const found = SETTINGS_TABS.find((candidate) => candidate.key === key);
  if (!found) throw new Error(`no ${key}`);
  return found;
};

describe("the settings' explanations", () => {
  it.each([
    ["ai-defaults", aiDefaultsSchema],
    ["notifications", notificationSettingsSchema],
    ["dictionary", dictionarySettingsSchema],
    ["video-vocabulary", videoVocabularySettingsSchema],
    ["motivation", motivationSettingsSchema],
  ])("cover %s", (key, schema) => {
    expect(
      tab(key)
        .fields.map((field) => field.key)
        .sort(),
    ).toEqual(Object.keys(schema.shape).sort());
  });

  it("have an address each", () => {
    const [temperature] = tab("ai-defaults").fields.filter(({ key }) => key === "temperature");
    const href = settingsHref(tab("ai-defaults"), temperature);
    expect(settingsPlace(href.split("#")[1] ?? "")).toEqual({ tab: tab("ai-defaults"), field: "temperature" });
    expect(settingsPlace("#tts")).toEqual({ tab: tab("tts"), field: null });
    expect(settingsPlace("#nothing")).toBeNull();
  });
});
