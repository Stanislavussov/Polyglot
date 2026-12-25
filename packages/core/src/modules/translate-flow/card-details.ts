import { logEvent as defaultLogEvent, errorFields } from "../../observability/events.js";
import type { AIPort } from "../../ports/ai.port.js";
import type { LanguageCachePort } from "../../ports/language-cache.port.js";
import type { SettingsPort } from "../../ports/settings.port.js";
import type { TranslationTemplateRepository } from "../../ports/translation-template.repository.js";
import type { UserRepository } from "../../ports/user.repository.js";
import type { VocabularyRepository } from "../../ports/vocabulary.repository.js";
import { resolveDefaultAIModel } from "../../shared/ai-model.js";
import { resolveOutputConfig } from "../../shared/translation-template.service.js";
import type { QuotaSubject } from "../entitlements/quota.js";
import { generateCardDetails } from "../translation/card-details.service.js";
import { SOURCE_DETAILS } from "../translation/deferred-details.js";
import type { TranslateOutput } from "../translation/types.js";
import { toVocabularyInput } from "../vocabulary/vocabulary-mapper.js";

export interface CardDetailsDeps {
  settings: SettingsPort;
  users: Pick<UserRepository, "getSettings">;
  templates: Pick<TranslationTemplateRepository, "getByUserId">;
  ai: Pick<AIPort, "generateObject">;
}

export interface CardForDetails {
  user: QuotaSubject;
  output: TranslateOutput;
  inputType: "word" | "phrase";
}

/** The part as the learner's dictionary already holds it, if it does for this very translation. */
function withSavedDetails(output: TranslateOutput, saved: TranslateOutput, part: string): TranslateOutput | null {
  const deferredDetails = (output.deferredDetails ?? []).filter((waiting) => waiting !== part);
  if (part === SOURCE_DETAILS) {
    const usage = saved.sourceUsage;
    if (!usage?.explanation || !output.sourceUsage || saved.nativeMeaning !== output.nativeMeaning) return null;
    const { explanation, examples, recallHint } = usage;
    return { ...output, deferredDetails, sourceUsage: { ...output.sourceUsage, explanation, examples, recallHint } };
  }
  const shown = output.translations[part];
  const stored = saved.translations[part];
  if (!shown || !stored?.usageNote || stored.text !== shown.text) return null;
  const { examples, usageNote, alternatives, connotationWarning } = stored;
  return {
    ...output,
    deferredDetails,
    translations: {
      ...output.translations,
      [part]: { ...shown, examples, usageNote, alternatives, connotationWarning },
    },
  };
}

/** One folded part of a card, asked for when the learner opens it. No translation is counted: the card was. */
export async function loadCardDetails(
  deps: CardDetailsDeps,
  { user, output, inputType }: CardForDetails,
  part: string,
  /** The same word in the learner's dictionary: what it already holds is not paid for twice. */
  saved: TranslateOutput | null = null,
): Promise<TranslateOutput> {
  if (!output.deferredDetails?.includes(part)) return output;
  const kept = saved && withSavedDetails(output, saved, part);
  if (kept) return kept;
  const [settings, template, model] = await Promise.all([
    deps.users.getSettings(user.id),
    deps.templates.getByUserId(user.id),
    resolveDefaultAIModel(deps.settings, user.subscriptionPlan),
  ]);
  return generateCardDetails(
    {
      output,
      part,
      nativeLang: settings?.nativeLang ?? "en",
      inputType,
      outputConfig: resolveOutputConfig(
        template ? { name: template.name, fields: template.fields } : null,
        inputType,
        output.original.length,
      ),
      model,
      userId: user.id,
    },
    deps.ai.generateObject,
  );
}

export interface CompleteSavedCardDeps extends CardDetailsDeps {
  languageCache: Pick<LanguageCachePort, "getLang">;
  vocabulary: Pick<VocabularyRepository, "findById" | "updateEntry" | "updateTranslation">;
  logEvent?: typeof defaultLogEvent;
}

/**
 * Fills in what a saved card still lacks: reviews, games and the bot's cards all read the examples and notes of a
 * saved word. Runs after the save has answered, so it never throws; a part that failed is logged and stays empty.
 */
export async function completeSavedCard(
  deps: CompleteSavedCardDeps,
  card: CardForDetails,
  entryId: number,
): Promise<void> {
  const log = deps.logEvent ?? defaultLogEvent;
  const missing = card.output.deferredDetails ?? [];
  if (missing.length === 0) return;
  try {
    const entry = await deps.vocabulary.findById(entryId);
    if (!entry) return;
    await Promise.all(
      missing.map(async (part) => {
        const langId = part === SOURCE_DETAILS ? null : (deps.languageCache.getLang(part)?.id ?? null);
        const stored = entry.translations.find((translation) => translation.targetLangId === langId);
        // Save also brings back a word kept from before: its own details, or another meaning, are not overwritten.
        const lacksDetails =
          part === SOURCE_DETAILS
            ? entry.sourceUsage?.explanation === ""
            : stored !== undefined &&
              stored.text === card.output.translations[part]?.text &&
              !stored.usageNote &&
              (stored.details?.examples ?? []).length === 0;
        if (!lacksDetails) return;
        try {
          const full = toVocabularyInput(
            await loadCardDetails(deps, card, part),
            entry.sourceLangId,
            card.inputType,
            (code) => deps.languageCache.getLang(code)?.id ?? null,
          );
          if (part === SOURCE_DETAILS) {
            await deps.vocabulary.updateEntry(entryId, { sourceUsage: full.sourceUsage });
            return;
          }
          const fresh = full.translations.find((translation) => translation.targetLangId === langId);
          if (!fresh || langId === null) return;
          await deps.vocabulary.updateTranslation(entryId, langId, {
            usageNote: fresh.usageNote ?? null,
            connotationWarning: fresh.connotationWarning ?? null,
            details: fresh.details,
          });
        } catch (error) {
          log("vocabulary.details_failed", { entryId, part, ...errorFields(error) }, "error");
        }
      }),
    );
  } catch (error) {
    log("vocabulary.details_failed", { entryId, ...errorFields(error) }, "error");
  }
}
