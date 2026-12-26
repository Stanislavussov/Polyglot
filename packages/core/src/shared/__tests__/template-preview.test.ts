import { describe, expect, it } from "vitest";
import { getSupportedLangs } from "../../modules/i18n/i18n.js";
import { applyTemplateFields, templatePreviewOutput } from "../template-preview.js";
import { DEFAULT_TEMPLATE, TEMPLATE_FIELD_KEYS } from "../translation-template.types.js";

const allOn = { synonyms: true, examples: true, alternatives: true, equivalentNote: true };
const allOff = {
  synonyms: false,
  examples: false,
  alternatives: false,
  equivalentNote: false,
};
const sample = templatePreviewOutput("ru");

describe("applyTemplateFields", () => {
  it("keeps every section when every field is on", () => {
    expect(applyTemplateFields(sample, allOn)).toEqual(sample);
  });

  it("drops the sections the template turns off, keeping the translation and its note", () => {
    const en = applyTemplateFields(sample, allOff).translations.en;

    expect(en).toEqual({
      text: "a piece of cake",
      usageNote: "Разговорное выражение. В деловом письме лучше написать very easy.",
      synonyms: [],
      examples: [],
      alternatives: [],
    });
  });

  it("follows the default template: everything but alternatives", () => {
    const en = applyTemplateFields(sample, DEFAULT_TEMPLATE.fields).translations.en;

    expect(en?.synonyms).not.toEqual([]);
    expect(en?.examples).toHaveLength(3);
    expect(en?.equivalentNote).toBeTruthy();
    expect(en?.alternatives).toEqual([]);
  });
});

describe("templatePreviewOutput", () => {
  it.each(getSupportedLangs())("has something to show for every switch in %s", (lang) => {
    const card = templatePreviewOutput(lang);
    const bare = JSON.stringify(applyTemplateFields(card, allOff));

    expect(card.sourceLang).toBe(lang);
    expect(Object.keys(card.translations)).not.toContain(lang);
    for (const key of TEMPLATE_FIELD_KEYS) {
      expect(JSON.stringify(applyTemplateFields(card, { ...allOff, [key]: true })), key).not.toBe(bare);
    }
  });
});
