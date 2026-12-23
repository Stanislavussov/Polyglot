import type { TemplateFields, TranslateResult } from "./types";

export const TEMPLATE_FIELD_KEYS: (keyof TemplateFields)[] = [
  "synonyms",
  "examples",
  "alternatives",
  "equivalentNote",
  "connotationWarning",
];

/** The shown card without the parts just turned off; the server trims the next ones itself (core's applyTemplateFields). */
export function withoutHiddenFields(card: TranslateResult, fields: TemplateFields): TranslateResult {
  if (card.sentence) return card;
  return {
    ...card,
    sourceUsage: card.sourceUsage && {
      ...card.sourceUsage,
      synonyms: fields.synonyms ? card.sourceUsage.synonyms : [],
      examples: fields.examples ? card.sourceUsage.examples : [],
    },
    translations: card.translations.map((translation) => ({
      ...translation,
      synonyms: fields.synonyms ? translation.synonyms : [],
      examples: fields.examples ? translation.examples : [],
      alternatives: fields.alternatives ? translation.alternatives : [],
      equivalentNote: fields.equivalentNote ? translation.equivalentNote : null,
      expressionType: fields.equivalentNote ? translation.expressionType : null,
      connotationWarning: fields.connotationWarning ? translation.connotationWarning : null,
    })),
  };
}

/** Parts turned on after the card was made: the AI never wrote them, so only a new translation can show them. */
export function missingFields(madeWith: TemplateFields, now: TemplateFields): (keyof TemplateFields)[] {
  return TEMPLATE_FIELD_KEYS.filter((key) => now[key] && !madeWith[key]);
}
