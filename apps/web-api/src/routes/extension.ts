import {
  AICircuitOpenError,
  AITimeoutError,
  arrangeLookupSections,
  creditEffort,
  DETAIL_SECTIONS,
  defaultFeatureAccess,
  LOOKUP_SECTION_MODES,
  LOOKUP_SECTIONS,
  logEvent,
  MAX_CONTEXT_LENGTH,
  MAX_QUICK_LOOKUP_LENGTH,
  type QuickDetailOutcome,
  type QuickLookupOutcome,
  resolvePronounceableText,
  runQuickDetail,
  runQuickLookup,
  runTranslation,
  SECTION_FEATURES,
  saveTranslationToDictionary,
  selectPronounceableLangs,
  type User,
} from "@polyglot/core";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { EXTENSION_TOKEN_PATH } from "../auth/extension-guard.js";
import {
  readSpeechToken,
  redeemConnectCode,
  signConnectCode,
  signExtensionToken,
  signSpeechToken,
} from "../auth/extension-token.js";
import type { WebServices } from "../services.js";
import { audioAccess, languageOrder, speak } from "./card-audio.js";
import { countFeatureUse } from "./learn-shared.js";

const base64url = z.string().regex(/^[\w-]{43}$/);
const codeSchema = z.object({ challenge: base64url });
const tokenSchema = z.object({
  code: z.string().min(1).max(400),
  verifier: base64url,
  browser: z.string().trim().min(1).max(40),
});
// Generous on purpose: core cuts a longer sentence, and a card must not fail over it.
const contextField = z
  .string()
  .max(MAX_CONTEXT_LENGTH * 10)
  .optional();
const lookupSchema = z.object({
  // Generous on purpose: the length rule (and its message) belongs to core.
  text: z.string().max(2_000),
  pageLang: z.string().max(35).optional(),
  context: contextField,
});
const saveSchema = z.object({
  text: z.string().trim().min(1).max(MAX_QUICK_LOOKUP_LENGTH),
  sourceLang: z.string().min(2).max(8),
  context: contextField,
});
const detailSchema = z.object({
  text: z.string().max(2_000),
  sourceLang: z.string().min(2).max(8),
  section: z.enum(DETAIL_SECTIONS),
  context: contextField,
});
const sectionsSchema = z
  .object({
    sections: z
      .array(z.object({ id: z.enum(LOOKUP_SECTIONS), mode: z.enum(LOOKUP_SECTION_MODES) }).strict())
      .max(LOOKUP_SECTIONS.length),
  })
  .strict();
const visitUrl = z.url({ protocol: /^https?$/ }).max(2_000);
const visitSchema = z.object({
  text: z.string().trim().min(1).max(2_000),
  translation: z.string().max(2_000).nullable().default(null),
  context: z.string().max(2_000).nullable().default(null),
  url: visitUrl.nullable().default(null),
  title: z.string().max(1_000).nullable().default(null),
});
/** No word = all of them. */
const forgetSchema = z.object({ word: visitSchema.pick({ text: true, url: true }).optional() });
const historyPageSchema = z.object({ before: z.coerce.number().int().positive().optional() });
const HISTORY_PAGE = 30;
const speakSchema = z.object({ token: z.string().min(1).max(2_000) });
const idSchema = z.object({ id: z.coerce.number().int().positive() });

type ShownWord = Pick<Extract<QuickLookupOutcome, { status: "done" }>, "text" | "sourceLang" | "translations">;

const perMinute = (max: number) => ({ config: { rateLimit: { max, timeWindow: "1 minute" } } });

type Refusal = Exclude<QuickLookupOutcome | QuickDetailOutcome, { status: "done" }>;

function refuse(reply: FastifyReply, outcome: Refusal): FastifyReply {
  switch (outcome.status) {
    case "limit":
      return reply.status(429).send({ code: "limit", limit: outcome.limit, resetAt: outcome.resetAt.toISOString() });
    case "rejected":
      return reply.status(422).send({ code: "rejected", reason: outcome.reason });
    case "locked":
      return reply.status(403).send({ code: "locked" });
    default:
      return reply.status(422).send({ code: outcome.status });
  }
}

/** A slow or paused AI is the learner's "try again", not a fault of ours. */
async function orTimeout(reply: FastifyReply, answer: () => Promise<object>): Promise<object> {
  try {
    return await answer();
  } catch (err) {
    if (err instanceof AITimeoutError || err instanceof AICircuitOpenError) {
      return reply.status(504).send({ code: "timeout" });
    }
    throw err;
  }
}

export function extensionRoutes(app: FastifyInstance, services: WebServices, secret: string): void {
  const connections = services.extensionConnectionRepository;

  /** A token per word that can be heard: like the card's speaker buttons, every language but the learner's own. */
  async function wordAudio(user: User, { text, sourceLang, translations }: ShownWord) {
    const order = await languageOrder(services, user.id);
    const card = {
      sourceLang,
      original: text,
      translations: Object.fromEntries(translations.map((entry) => [entry.lang, entry])),
    };
    const tokens = selectPronounceableLangs(card, order).map((lang) => [
      lang,
      signSpeechToken(secret, user.id, { lang, text: resolvePronounceableText(card, lang, order) }),
    ]);
    return { access: await audioAccess(services, user), tokens: Object.fromEntries(tokens) as Record<string, string> };
  }

  const featureAccess = services.featureAccess ?? defaultFeatureAccess;
  const cardSections = async (userId: number) =>
    arrangeLookupSections(await services.lookupSectionsRepository.get(userId));

  /** The card's layout for the settings page, with the sections this plan does not include. */
  async function sectionSettings(user: User) {
    const features = await featureAccess.listFeatures(user);
    const locked = Object.entries(SECTION_FEATURES).flatMap(([id, feature]) => (features.has(feature) ? [] : [id]));
    return { sections: await cardSections(user.id), locked };
  }

  // ── The website's side: a signed-in learner connects a browser and can cut it off ──

  app.get("/api/extensions", async (request) => ({
    items: (await connections.listForUser(request.learner.id)).map(({ id, browser, createdAt, lastUsedAt }) => ({
      id,
      browser,
      createdAt: createdAt.toISOString(),
      lastUsedAt: lastUsedAt.toISOString(),
    })),
  }));

  app.post("/api/extensions/code", perMinute(20), async (request, reply) => {
    const parsed = codeSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_challenge" });
    return { code: signConnectCode(secret, request.learner.id, parsed.data.challenge) };
  });

  app.delete("/api/extensions/:id", async (request, reply) => {
    const parsed = idSchema.safeParse(request.params);
    if (!parsed.success || !(await connections.remove(parsed.data.id, request.learner.id))) {
      return reply.status(404).send({ code: "not_found" });
    }
    logEvent("extension.disconnected", { userId: request.learner.id, by: "website" });
    return reply.status(204).send();
  });

  app.get("/api/extensions/sections", async (request) => sectionSettings(request.learner));

  app.put("/api/extensions/sections", async (request, reply) => {
    const parsed = sectionsSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_sections" });
    await services.lookupSectionsRepository.save(request.learner.id, arrangeLookupSections(parsed.data.sections));
    return sectionSettings(request.learner);
  });

  // ── Words from the extension, for a learner who keeps them in the account ──

  const visits = services.lookupHistoryRepository;

  app.get("/api/extensions/history", async (request, reply) => {
    const parsed = historyPageSchema.safeParse(request.query);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_page" });
    // One more than a page tells whether there is a next one.
    const found = await visits.list(request.learner.id, HISTORY_PAGE + 1, parsed.data.before);
    return {
      items: found.slice(0, HISTORY_PAGE).map(({ id, text, translation, context, url, title, lookedUpAt }) => ({
        id,
        text,
        translation,
        context,
        url,
        title,
        lookedUpAt: lookedUpAt.toISOString(),
      })),
      more: found.length > HISTORY_PAGE,
    };
  });

  app.delete("/api/extensions/history", async (request, reply) => {
    await visits.clear(request.learner.id);
    return reply.status(204).send();
  });

  app.delete("/api/extensions/history/:id", async (request, reply) => {
    const parsed = idSchema.safeParse(request.params);
    if (!parsed.success) return reply.status(404).send({ code: "not_found" });
    await visits.remove(request.learner.id, parsed.data.id);
    return reply.status(204).send();
  });

  // ── The extension's side ──

  app.post(EXTENSION_TOKEN_PATH, perMinute(20), async (request, reply) => {
    const parsed = tokenSchema.safeParse(request.body);
    const userId = parsed.success ? redeemConnectCode(secret, parsed.data.code, parsed.data.verifier) : null;
    if (!parsed.success || userId === null) return reply.status(400).send({ code: "invalid_code" });
    const connection = await connections.create(userId, parsed.data.browser);
    logEvent("extension.connected", { userId, browser: connection.browser });
    return { token: signExtensionToken(secret, { connectionId: connection.id, userId }) };
  });

  app.post("/api/ext/disconnect", async (request, reply) => {
    await connections.remove(request.extensionConnectionId, request.learner.id);
    logEvent("extension.disconnected", { userId: request.learner.id, by: "extension" });
    return reply.status(204).send();
  });

  app.post("/api/ext/lookup", perMinute(60), async (request, reply) => {
    const parsed = lookupSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_text" });
    const { text, pageLang, context } = parsed.data;
    return orTimeout(reply, async () => {
      const [outcome, sections] = await Promise.all([
        runQuickLookup(
          { user: request.learner, text, ...(pageLang ? { pageLang } : {}), ...(context ? { context } : {}) },
          {
            settings: services.settings,
            translationRequests: services.translationRequestRepository,
            users: services.userRepository,
            vocabulary: services.vocabularyRepository,
            languageCache: services.languageCache,
            quickTranslations: services.quickTranslationRepository,
            ai: services.ai,
          },
        ),
        cardSections(request.learner.id),
      ]);
      if (outcome.status !== "done") return refuse(reply, outcome);
      const { status: _status, ...body } = outcome;
      return {
        ...body,
        audio: await wordAudio(request.learner, outcome),
        sections: sections.filter(({ mode }) => mode !== "off"),
      };
    });
  });

  // Sent only by an extension whose learner switched it on; a lookup itself never carries the page's address.
  app.post("/api/ext/remember", perMinute(60), async (request, reply) => {
    const parsed = visitSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_visit" });
    await visits.add(request.learner.id, parsed.data);
    return {};
  });

  app.post("/api/ext/forget", perMinute(60), async (request, reply) => {
    const parsed = forgetSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_visit" });
    const { word } = parsed.data;
    await (word ? visits.removeWord(request.learner.id, word) : visits.clear(request.learner.id));
    return {};
  });

  app.post("/api/ext/detail", perMinute(60), async (request, reply) => {
    const parsed = detailSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_text" });
    const { context, ...asked } = parsed.data;
    return orTimeout(reply, async () => {
      const outcome = await runQuickDetail(
        { user: request.learner, ...asked, ...(context ? { context } : {}) },
        {
          settings: services.settings,
          translationRequests: services.translationRequestRepository,
          users: services.userRepository,
          featureAccess,
          quickDetails: services.quickDetailRepository,
          encyclopedia: services.encyclopedia,
          ai: services.ai,
        },
      );
      if (outcome.status !== "done") return refuse(reply, outcome);
      const feature = SECTION_FEATURES[asked.section];
      if (feature) countFeatureUse(services, request.learner, feature);
      const { status: _status, ...body } = outcome;
      return body;
    });
  });

  app.post("/api/ext/speak", perMinute(30), async (request, reply) => {
    const parsed = speakSchema.safeParse(request.body);
    const word = parsed.success ? readSpeechToken(secret, request.learner.id, parsed.data.token) : null;
    if (!word) return reply.status(400).send({ code: "invalid_token" });
    return speak(services, request.learner, reply, word.lang, word.text, "extension");
  });

  // Save makes the full card the website would, once: far fewer words are saved than looked up.
  // It is a normal translation, so it counts as one.
  app.post("/api/ext/save", perMinute(20), async (request, reply) => {
    const parsed = saveSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_text" });
    const { text, sourceLang, context } = parsed.data;
    const user = request.learner;

    // A repeated tap, or a retry after the browser gave up waiting, must not pay for a second card.
    const language = services.languageCache.getLang(sourceLang);
    const kept = language && (await services.vocabularyRepository.findByOriginalAndSource(user.id, text, language.id));
    if (kept) return { entryId: kept.id };

    const outcome = await runTranslation(
      {
        user,
        text,
        channel: "extension",
        // `once`: the word may be in a language the learner does not study, and stays out of their settings.
        // The sentence keeps the saved card on the meaning the learner has just been shown.
        answer: {
          sourceLang,
          once: true,
          asWritten: true,
          ...(context ? { context: context.slice(0, MAX_CONTEXT_LENGTH) } : {}),
        },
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
      },
    );
    if (outcome.status === "limit") {
      return reply.status(429).send({ code: "limit", reason: outcome.reason, resetAt: outcome.resetAt.toISOString() });
    }
    if (outcome.status === "timeout") return reply.status(504).send({ code: "timeout" });
    if (outcome.status !== "done" || outcome.inputType === "sentence") {
      return reply.status(422).send({ code: "cannot_save" });
    }
    await creditEffort(services.momentumService, {
      userId: user.id,
      kind: "translate",
      dedupeKey: `translate:${outcome.translationRequestId}`,
    });
    const entryId = await saveTranslationToDictionary(
      {
        languageCache: services.languageCache,
        vocabulary: services.vocabularyRepository,
        dictionaries: services.vocabularyDictionaryRepository,
      },
      user.id,
      outcome.output,
      outcome.inputType,
      "extension",
    );
    if (entryId === null) return reply.status(422).send({ code: "cannot_save" });
    await creditEffort(services.momentumService, { userId: user.id, kind: "save", dedupeKey: `save:${entryId}` });
    return { entryId };
  });
}
