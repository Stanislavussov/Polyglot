import { PassThrough } from "node:stream";
import {
  AITimeoutError,
  applyTemplateFields,
  completeSavedCard,
  creditEffort,
  type Example,
  enrichTrace,
  errorFields,
  FEATURE_KEYS,
  isEtymologyEligible,
  isSupportedLanguage,
  loadCardDetails,
  logEvent,
  MAX_LEARNING_LANGS,
  resolvePronounceableText,
  resolveTemplate,
  runTranslation,
  SOURCE_DETAILS,
  saveTranslationToDictionary,
  selectPronounceableLangs,
  type TemplateFields,
  type TranslateOutput,
  type TranslationOutcome,
  toTranslateOutput,
  type User,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { audioAccess, languageOrder, speak } from "./card-audio.js";
import { cardFeatures } from "./card-explore.js";
import { langCode } from "./lang-code.js";
import { countFeatureUse, featureLocked, hasFeature } from "./learn-shared.js";
import { signSaveToken, verifySaveToken } from "./save-token.js";

const saveSchema = z.object({ token: z.string().min(1).max(200_000) });
const audioSchema = saveSchema.extend({ lang: z.string().min(2).max(8) });
const detailsSchema = saveSchema.extend({ part: z.string().min(2).max(8) });

const bodySchema = z.object({
  // Generous on purpose: the length rule (and its message) belongs to core's input validation.
  text: z.string().max(2_000),
  // Set by the answer to a question, as the bot's buttons do: a chosen source
  // language, "translate as written", or a chosen meaning.
  sourceLang: z.string().min(2).max(8).optional(),
  asWritten: z.boolean().optional(),
  context: z.string().trim().min(1).max(200).optional(),
  // "Clarify translation" on a shown card: the same re-run as an answered question, but a paid card action.
  clarify: z.boolean().optional(),
  // "Other meaning": every translation shown so far, per target language, for the new card to avoid.
  negativeConstraints: z.record(z.string().min(2).max(8), z.array(z.string().max(500)).max(20)).optional(),
  // The bot's tr:oos:add "Add and translate": join the learning set, then translate from it.
  addLanguage: z.string().min(2).max(8).optional(),
  // "Translate once": `sourceLang` from outside the learning set, for this request only — nothing is saved.
  once: z.boolean().optional(),
  // A meaning picked from the card's own list: the card is re-made for that sense.
  sense: z.string().trim().min(1).max(200).optional(),
  // The page asks for each folded part when it is opened. A page from before that sends nothing and gets a whole card.
  lazyDetails: z.boolean().optional(),
});

const texts = (items: { text: string }[] | null | undefined) => (items ?? []).map((item) => item.text);
const examples = (items: Example[] | null | undefined) =>
  (items ?? []).map((e) => ({ context: e.context, target: e.target, native: e.native ?? null }));

/** Everything the bot card shows, minus what only the bot renders (keyboards, dictionary context). */
export function toTranslateResult(
  output: TranslateOutput,
  targetLangs: string[],
  savedEntryId: number | null,
  sentence: boolean,
  needsReview = false,
) {
  return {
    original: output.original,
    sourceLang: output.sourceLang,
    targetLangs,
    sentence,
    emoji: output.emoji ?? null,
    nativeMeaning: output.nativeMeaning ?? null,
    unverified: output.unverified === true || needsReview,
    correction: output.correction
      ? {
          original: output.correction.original,
          corrected: output.correction.corrected,
          explanation: output.correction.explanation,
        }
      : null,
    sourceUsage: output.sourceUsage
      ? {
          headword: output.sourceUsage.headword ?? null,
          explanation: output.sourceUsage.explanation,
          synonyms: texts(output.sourceUsage.synonyms),
          examples: examples(output.sourceUsage.examples),
        }
      : null,
    translations: Object.entries(output.translations).map(([lang, t]) => ({
      lang,
      text: t.text,
      expressionType: t.expressionType ?? null,
      equivalentNote: t.equivalentNote ?? null,
      usageNote: t.usageNote ?? null,
      connotationWarning: t.connotationWarning ?? null,
      alternatives: texts(t.alternatives),
      synonyms: texts(t.synonyms),
      examples: examples(t.examples),
    })),
    senses: output.senses
      ? {
          langs: output.senses.langs,
          items: output.senses.items.map(({ anchor, labels }) => ({ anchor, labels })),
        }
      : null,
    // What the card folds away and does not hold yet: a language, or "source".
    deferredDetails: output.deferredDetails ?? [],
    savedEntryId,
  };
}

/** The fields the user's cards show: their saved template, or the default one. */
export async function templateFields(services: WebServices, userId: number): Promise<TemplateFields> {
  const saved = await services.translationTemplateRepository.getByUserId(userId);
  return resolveTemplate(saved ? { name: saved.name, fields: saved.fields } : null).fields;
}

/** The entry a learner already keeps for this card — what makes a re-translated saved word show Remove, not Save. */
async function activeEntryId(services: WebServices, userId: number, output: TranslateOutput): Promise<number | null> {
  const sourceLang = services.languageCache.getLang(output.sourceLang);
  if (!sourceLang) return null;
  const existing = await services.vocabularyRepository.findByOriginalAndSource(userId, output.original, sourceLang.id);
  return existing?.isActive ? existing.id : null;
}

/** What a card says about its learner rather than about the word: the same for every card of one reply. */
export async function learnerCardContext(services: WebServices, user: User) {
  const [features, order, access] = await Promise.all([
    cardFeatures(services, user),
    languageOrder(services, user.id),
    audioAccess(services, user),
  ]);
  return { user, features, order, access };
}

interface WordCard {
  output: TranslateOutput;
  inputType: "word" | "phrase";
  targetLangs: string[];
  needsReview?: boolean;
  context?: string | null;
}

/** A finished word card as the page gets it, with all its actions, whether the AI has just made it or it was ready. */
export async function wordCardBody(
  services: WebServices,
  saveSecret: string,
  learner: Awaited<ReturnType<typeof learnerCardContext>>,
  fields: TemplateFields,
  { output, inputType, targetLangs, needsReview, context }: WordCard,
) {
  const savedEntryId = await activeEntryId(services, learner.user.id, output);
  return {
    // The dictionary keeps the whole card; only the shown card drops what the template turns off, as the bot's does.
    ...toTranslateResult(applyTemplateFields(output, fields), targetLangs, savedEntryId, false, needsReview),
    inputType,
    // The full card, signed: Save stores what the dictionary keeps, not the template-trimmed view.
    saveToken: signSaveToken(saveSecret, { userId: learner.user.id, inputType, output }),
    context: context ?? null,
    etymologyEligible: isEtymologyEligible(inputType),
    features: learner.features,
    // The card's speaker buttons.
    audio: { langs: selectPronounceableLangs(output, learner.order), access: learner.access },
  };
}

const detailsDeps = (services: WebServices) => ({
  settings: services.settings,
  users: services.userRepository,
  templates: services.translationTemplateRepository,
  ai: services.ai,
});

export function translateRoutes(app: FastifyInstance, services: WebServices, saveSecret: string): void {
  // Saved words whose missing parts are being written now: a row opened meanwhile waits for them, not paying twice.
  const completing = new Map<number, Promise<void>>();

  // The bot's Save button: only an explicit tap puts a word in the dictionary.
  app.post("/api/translate/save", async (request, reply) => {
    const parsed = saveSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_token" });
    const user = request.learner;
    const card = verifySaveToken(saveSecret, parsed.data.token);
    if (!card || card.userId !== user.id) return reply.status(403).send({ code: "invalid_token" });
    const entryId = await saveTranslationToDictionary(
      {
        languageCache: services.languageCache,
        vocabulary: services.vocabularyRepository,
        dictionaries: services.vocabularyDictionaryRepository,
      },
      user.id,
      card.output,
      card.inputType,
      "web",
    );
    if (entryId === null) return reply.status(422).send({ code: "unsupported_language" });
    await creditEffort(services.momentumService, { userId: user.id, kind: "save", dedupeKey: `save:${entryId}` });
    // Save answers at once; what the learner never opened is written for their reviews behind it.
    const completion = completeSavedCard(
      { ...detailsDeps(services), languageCache: services.languageCache, vocabulary: services.vocabularyRepository },
      { user, output: card.output, inputType: card.inputType },
      entryId,
    ).finally(() => {
      if (completing.get(entryId) === completion) completing.delete(entryId);
    });
    completing.set(entryId, completion);
    return { entryId };
  });

  // One folded part of a shown card, written when the learner opens it. The signed card is the permission: it was
  // already counted as a translation, and nobody can have free text explained.
  app.post(
    "/api/translate/details",
    { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const parsed = detailsSchema.safeParse(request.body);
      if (!parsed.success) return reply.status(400).send({ code: "invalid_token" });
      const user = request.learner;
      const { token, part } = parsed.data;
      const card = verifySaveToken(saveSecret, token);
      if (!card || card.userId !== user.id) return reply.status(403).send({ code: "invalid_token" });
      if (!card.output.deferredDetails?.includes(part)) return reply.status(404).send({ code: "not_found" });
      const startedAt = Date.now();
      try {
        const entryId = await activeEntryId(services, user.id, card.output);
        if (entryId !== null) await completing.get(entryId);
        const entry = entryId === null ? null : await services.vocabularyRepository.findById(entryId);
        const output = await loadCardDetails(
          detailsDeps(services),
          { user, output: card.output, inputType: card.inputType },
          part,
          entry && toTranslateOutput(entry, (id) => langCode(services, id) || undefined),
        );
        logEvent("card.details_loaded", { word: output.original, part, channel: "web", ms: Date.now() - startedAt });
        const shown = toTranslateResult(
          applyTemplateFields(output, await templateFields(services, user.id)),
          Object.keys(output.translations),
          null,
          false,
        );
        return {
          part,
          sourceUsage: part === SOURCE_DETAILS ? shown.sourceUsage : null,
          translation: shown.translations.find((translation) => translation.lang === part) ?? null,
          // The card with this part on it: Save then keeps exactly what was read.
          saveToken: signSaveToken(saveSecret, { ...card, output }),
        };
      } catch (err) {
        logEvent(
          "card.details_failed",
          { word: card.output.original, part, channel: "web", ms: Date.now() - startedAt, ...errorFields(err) },
          "error",
        );
        return reply.status(err instanceof AITimeoutError ? 504 : 502).send({ code: "details_failed" });
      }
    },
  );

  // A card not saved yet is spoken from its signed token: the text still comes from the server's own card,
  // never from the client, so nobody can spend speech credits on free text.
  app.post("/api/translate/audio", async (request, reply) => {
    const parsed = audioSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_token" });
    const user = request.learner;
    const card = verifySaveToken(saveSecret, parsed.data.token);
    if (!card || card.userId !== user.id) return reply.status(403).send({ code: "invalid_token" });
    const order = await languageOrder(services, user.id);
    if (!selectPronounceableLangs(card.output, order).includes(parsed.data.lang)) {
      return reply.status(404).send({ code: "not_found" });
    }
    return speak(
      services,
      user,
      reply,
      parsed.data.lang,
      resolvePronounceableText(card.output, parsed.data.lang, order),
    );
  });

  app.post("/api/translate", async (request, reply) => {
    const parsed = bodySchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_text" });
    const { text, clarify, addLanguage, lazyDetails, ...answer } = parsed.data;
    const user = request.learner;
    if (addLanguage !== undefined) {
      if (!isSupportedLanguage(addLanguage)) return reply.status(400).send({ code: "invalid_language" });
      const settings = await services.userRepository.getSettings(user.id);
      const nativeLang = settings?.nativeLang ?? "en";
      const learning = (settings?.learningLangs ?? []).filter((code) => code !== nativeLang);
      if (addLanguage !== nativeLang && !learning.includes(addLanguage)) {
        if (learning.length >= MAX_LEARNING_LANGS) {
          return reply.status(422).send({ code: "max_languages", limit: MAX_LEARNING_LANGS });
        }
        await services.userRepository.updateLearningLangs(user.id, [...learning, addLanguage]);
        logEvent("language.added_from_out_of_set", { sourceLang: addLanguage, surface: "web" });
      }
      answer.sourceLang = addLanguage;
    }
    // A picked meaning stays free: choosing among meanings the card already lists is part of reading it.
    if (clarify === true || answer.negativeConstraints) {
      if (!(await hasFeature(services, user, FEATURE_KEYS.clarification))) {
        return featureLocked(reply, FEATURE_KEYS.clarification);
      }
      countFeatureUse(services, user, FEATURE_KEYS.clarification);
      enrichTrace({ feature: "clarification" });
    }

    // A client that sends this Accept header gets the card as it settles, one JSON
    // line per step; every other client (older pages, CardExplore) keeps one JSON reply.
    const streaming = request.headers.accept?.includes(NDJSON) === true;
    const fields = streaming ? await templateFields(services, user.id) : null;
    const stream = streaming ? new PassThrough() : null;
    // The pipeline outlives a hard timeout, so a late preview can arrive after the last line.
    const writeLine = (line: StreamLine) => {
      if (stream && !stream.writableEnded) stream.write(`${JSON.stringify(line)}\n`);
    };
    if (stream) {
      // nginx buffers proxied replies by default, which would hold every preview until the end.
      void reply
        .header("content-type", `${NDJSON}; charset=utf-8`)
        .header("cache-control", "no-store")
        .header("x-accel-buffering", "no")
        .send(stream);
    }

    let answered: Answered;
    try {
      const outcome = await runTranslation(
        {
          user,
          text,
          channel: "web",
          ...(Object.keys(answer).length > 0 ? { answer } : {}),
          ...(lazyDetails ? { deferDetails: true } : {}),
        },
        {
          settings: services.settings,
          users: services.userRepository,
          translationRequests: services.translationRequestRepository,
          ...(services.subscriptionRepository ? { subscriptions: services.subscriptionRepository } : {}),
          templates: services.translationTemplateRepository,
          ai: services.ai,
          contextLookup: services.contextLookup,
          wordLanguageSweep: services.wordLanguageSweep,
          languageDetections: services.languageDetectionRepository,
          ...(fields
            ? {
                onPreview: (partial: TranslateOutput, targetLangs: string[], sentence: boolean) =>
                  writeLine({
                    type: "preview",
                    card: toTranslateResult(applyTemplateFields(partial, fields), targetLangs, null, sentence),
                  }),
              }
            : {}),
        },
      );
      answered = await answerFor(
        services,
        saveSecret,
        user,
        outcome,
        fields ?? (await templateFields(services, user.id)),
      );
    } catch (err) {
      logEvent("translation.failed", { channel: "web", ...errorFields(err) }, "error");
      if (!stream) throw err;
      answered = { status: 500, body: { code: "internal" } };
    }

    if (!stream) return reply.status(answered.status).send(answered.body);
    // The stream's HTTP status is always 200, so the real outcome is logged here for the dashboards.
    if (answered.status !== 200) {
      request.featureFailed = true;
      logEvent("translation.stream_outcome", { channel: "web", status: answered.status, code: answered.body.code });
    }
    writeLine(answered.status === 200 ? { type: "done", card: answered.body } : { type: "error", ...answered });
    stream.end();
    return reply;
  });
}

const NDJSON = "application/x-ndjson";

type Answered = { status: number; body: Record<string, unknown> };
type StreamLine =
  | { type: "preview"; card: ReturnType<typeof toTranslateResult> }
  | { type: "done"; card: Record<string, unknown> }
  | ({ type: "error" } & Answered);

/** The reply for a finished run — the same status and body whether it goes out whole or as a stream's last line. */
async function answerFor(
  services: WebServices,
  saveSecret: string,
  user: User,
  outcome: TranslationOutcome,
  fields: TemplateFields,
): Promise<Answered> {
  switch (outcome.status) {
    case "rejected":
      return { status: 422, body: { code: "rejected", reason: outcome.reason, maxLength: outcome.maxLength } };
    case "no_languages":
      return { status: 422, body: { code: "no_languages" } };
    case "limit":
      return { status: 429, body: { code: "limit", reason: outcome.reason, resetAt: outcome.resetAt.toISOString() } };
    case "needs_language":
      return {
        status: 422,
        body: { code: "needs_language", kind: outcome.kind, text: outcome.text, languages: outcome.candidates },
      };
    case "add_language":
      return {
        status: 422,
        body: {
          code: "add_language",
          lang: outcome.lang,
          supported: outcome.supported,
          text: outcome.text,
          ...(outcome.candidates ? { languages: outcome.candidates } : {}),
        },
      };
    case "needs_clarification":
      return { status: 422, body: { code: "needs_clarification", sourceLang: outcome.sourceLang, ...outcome.view } };
    case "timeout":
      return { status: 504, body: { code: "timeout" } };
    case "no_more_meanings":
      return { status: 422, body: { code: "no_more_meanings" } };
    case "done": {
      await creditEffort(services.momentumService, {
        userId: user.id,
        kind: "translate",
        dedupeKey: `translate:${outcome.translationRequestId}`,
      });
      const { output, inputType, targetLangs, needsReview, contextHint: context } = outcome;
      if (inputType !== "sentence") {
        const learner = await learnerCardContext(services, user);
        const card = { output, inputType, targetLangs, needsReview, context };
        return { status: 200, body: await wordCardBody(services, saveSecret, learner, fields, card) };
      }
      return {
        status: 200,
        body: {
          ...toTranslateResult(applyTemplateFields(output, fields), targetLangs, null, true, needsReview),
          inputType,
          // A sentence is not saved, so it has no token to speak from either.
          saveToken: null,
          context: context ?? null,
          etymologyEligible: isEtymologyEligible(inputType),
          features: await cardFeatures(services, user),
          audio: null,
        },
      };
    }
  }
}
